// Finds the text the portal can show, straight from its source, so a test can
// check that every piece of it has a translation.

// Stands for an expression inside a template literal.
export const PLACEHOLDER = '\u0001';

// Reads the string and template literals of a script. Expressions inside a
// template become one placeholder; literals nested in them are read as well.
export function readLiterals(source) {
  const literals = [];

  function readCode(index, closing) {
    let previous = '';
    while (index < source.length) {
      const char = source[index];
      if (closing && char === closing) {
        return index;
      }
      if (source.startsWith('//', index)) {
        index = source.indexOf('\n', index);
        if (index < 0) {
          return source.length;
        }
      } else if (source.startsWith('/*', index)) {
        index = source.indexOf('*/', index) + 2;
      } else if (char === '\'' || char === '"') {
        index = readString(index, char);
        previous = char;
      } else if (char === '`') {
        index = readTemplate(index);
        previous = char;
      } else if (char === '/' && (previous === '' || '(,=:[!&|?{};+>'.includes(previous))) {
        index = skipRegex(index);
        previous = '/';
      } else if (char === '{') {
        index = readCode(index + 1, '}') + 1;
        previous = '}';
      } else {
        if (!/\s/u.test(char)) {
          previous = char;
        }
        index += 1;
      }
    }
    return index;
  }

  function readString(start, quote) {
    let text = '';
    let index = start + 1;
    while (source[index] !== quote) {
      if (source[index] === '\\') {
        text += source[index + 1] === 'n' ? '\n' : source[index + 1];
        index += 2;
      } else {
        text += source[index];
        index += 1;
      }
    }
    literals.push({ text, offset: start });
    return index + 1;
  }

  function readTemplate(start) {
    let text = '';
    let index = start + 1;
    while (source[index] !== '`') {
      if (source[index] === '\\') {
        text += source[index + 1];
        index += 2;
      } else if (source.startsWith('${', index)) {
        text += PLACEHOLDER;
        index = readCode(index + 2, '}') + 1;
      } else {
        text += source[index];
        index += 1;
      }
    }
    literals.push({ text, offset: start });
    return index + 1;
  }

  function skipRegex(start) {
    let index = start + 1;
    let inClass = false;
    while (source[index] !== '/' || inClass) {
      if (source[index] === '\\') {
        index += 1;
      } else if (source[index] === '[') {
        inClass = true;
      } else if (source[index] === ']') {
        inClass = false;
      }
      index += 1;
    }
    return index + 1;
  }

  readCode(0, null);
  return literals.map((literal) => ({
    line: source.slice(0, literal.offset).split('\n').length,
    text: literal.text,
  }));
}

// Splits markup into what the reader sees: text between tags and the
// attributes the portal translates.
export function visibleTexts(markup) {
  const attributes = [...markup.matchAll(/(?:aria-label|title|placeholder)="([^"]*)"/gu)].map((match) => match[1]);
  const text = markup
    .replace(/<(code|pre|script|style)\b[\s\S]*?<\/\1>/gu, '<>')
    .replace(/<!--[\s\S]*?-->/gu, '')
    .replace(/[\w-]+="[^"]*"/gu, '')
    .split(/<[^>]*>/u);
  return [...text, ...attributes]
    // An expression glued to a word is an optional ending, such as a plural.
    .map((value) => value.replace(new RegExp(`(?<=\\p{L})${PLACEHOLDER}`, 'gu'), ''))
    .map((value) => value.replace(/\s+/gu, ' ').replace(/^[\s·]+|[\s·]+$/gu, ''))
    .filter((value) => /\p{L}{2}/u.test(value));
}

// Words that only appear on one side of the dictionary tell the languages
// apart without keeping a word list by hand.
export function wordsOnlyIn(texts, otherTexts) {
  const words = (values) => new Set(values.flatMap((value) => value.toLowerCase().match(/\p{L}{2,}/gu) ?? []));
  const other = words(otherTexts);
  return new Set([...words(texts)].filter((word) => !other.has(word)));
}
