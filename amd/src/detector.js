// This file is part of Moodle - http://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// Moodle is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Moodle.  If not, see <http://www.gnu.org/licenses/>.

/**
 * Pure dimensional-analysis (factor-label) expression *detector*.
 *
 * A JavaScript port of the detection and validation half of PHP
 * `filter_dimanalysis\local\parser`, so what the editor highlights is
 * exactly what the filter will lay out as stacked fractions at display
 * time. It never produces HTML and never mutates its input: it only
 * reports the [start, end) offsets of each recognised expression within
 * a string.
 *
 * Recognises the natural form
 *
 *     5 L x (1 mol / 22.4 L) x (46 g / 1 mol)
 *
 * (auto-detected when >= 2 terms are joined by x / X / U+00D7 / * /
 * U+00B7 / U+22C5 / U+2219 and at least one is a parenthesised "a / b"),
 * and the explicit `[da] ... [/da]` block, plus a given with a compound
 * unit ("65 mi/h x (...)") or written as a number-led first fraction,
 * "a × 10^n" numbers, and a power on a factor ("(100 cm / 1 m)^3"). Same
 * deliberate limits as the filter: parentheses nest one level; a bare
 * quantity may not contain a lone ASCII "x"; the expression must lie
 * within one string (one text node).
 *
 * @module      tiny_dimanalysis/detector
 * @copyright   2026 Moodle
 * @license     http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

/** @type {string[]} Multi-character multiplicative separators. */
const SEP_CHARS = ['×', '*', '·', '⋅', '∙'];

/** @type {string} Character class body (negated, used with the /u flag). */
const NOT_BARE = '[^()=/xX×*·⋅∙]';

/**
 * @type {string} The "× 10^" joiner of a scientific-notation number such as
 * "6.022 × 10^23": part of the number, never a separator between terms.
 */
const SCI_TIMES = '(?<=[\\d.])\\s*(?:×|·|[xX*])\\s*10\\s*\\^';

/**
 * @type {string} One unit of a bare quantity run: a NOT_BARE character, a
 * scientific-notation joiner, an "X" that starts an element symbol (Xe), or
 * a formula group such as "(OH)2".
 */
/** @type {string} A middle dot inside a unit, "J·s", "L·atm": part of the unit, never a separator. */
const UNIT_DOT = '(?<=[A-Za-zµ°])(?:·|⋅|∙)(?=[A-Za-zµ°])';
const UNIT_DOT_RE = new RegExp(UNIT_DOT, 'u');

const BARE = `(?:${SCI_TIMES}|${UNIT_DOT}|${NOT_BARE}|X(?=[a-z])|\\((?:[A-Z][a-z]?\\d*)+\\)\\d*)`;

/** @type {string} A number: "10^9", "500.", "6.022E23", "6.022 × 10^23" (ASCII or U+2212 minus). */
const NUMBER = '(?:10\\s*\\^\\s*[+\\-−]?\\d+'
    + '|\\d+(?:[.,]\\d+|\\.(?=\\s|$))?(?:[eE][+\\-−]?\\d+)?(?:\\s*(?:×|·|[xX*])\\s*10\\s*\\^\\s*[+\\-−]?\\d+)?)';

/** @type {string} A unit word inside a compound unit such as "mi/h". */
const UNIT = '[A-Za-zµ°][A-Za-z0-9µ°^]*';

/** @type {string} A quantity drawn in by expansion starts a word (not the "1" of "V1"). */
const WORD_START = '(?<![A-Za-z0-9_.^])';

/** @type {string[]} Length units whose power may be written without a caret ("m3"). */
const LENGTH_UNITS = ['m', 'cm', 'mm', 'dm', 'km', 'nm', 'pm', 'um', 'µm'];

/** @type {string[]} Units recognised when a run has no space after the number. */
const KNOWN_UNITS = [
    'molecules', 'particles', 'formula', 'atoms', 'ions', 'items',
    'mmol', 'umol', 'µmol', 'mol',
    'kcal', 'cal', 'kJ', 'J',
    'mL', 'dL', 'uL', 'µL', 'L',
    'mg', 'ug', 'µg', 'ng', 'kg', 'g',
    'kPa', 'Pa', 'atm', 'torr', 'bar', 'mmHg',
    'mol/L', 'M', 'km', 'dm', 'cm', 'mm', 'nm', 'pm', 'm',
    'min', 'ms', 'hr', 'h', 's',
    'K', 'eq', 'meq',
].sort((a, b) => b.length - a.length);

const DA_BLOCK = /\[da(\s+nocancel)?\]\s*([\s\S]*?)\s*\[\/da\]/gi;
const SEP_END = new RegExp(`(?:(?<=[\\s)])[xX]\\s*|\\s*(?:×|\\*|·|⋅|∙)\\s*)$`, 'u');
const SEP_START = new RegExp(`^(?:\\s*[xX](?=[\\s(])|\\s*(?:×|\\*|·|⋅|∙)\\s*)`, 'u');
const BARE_END = new RegExp(`${WORD_START}([+\\-−]?\\d${BARE}*)$`, 'u');
const BARE_START = new RegExp(`^([+\\-−]?\\d${BARE}*)`, 'u');
const COMPOUND_END = new RegExp(`${WORD_START}([+\\-−]?${NUMBER}\\s*${UNIT}/${UNIT})$`, 'u');
const COMPOUND_TERM = new RegExp(`^([+\\-−]?${NUMBER})\\s*(${UNIT})/(${UNIT})$`, 'u');
const FORMULA_GROUP_END = new RegExp(`\\d${BARE}*\\((?:[A-Z][a-z]?\\d*)+\\)$`, 'u');
const POWER_END = /\)\s*\^\s*[+\-−]?\d+$/u;
const POWER_START = /^\^\s*[+\-−]?\d+/u;
const POWERED_GROUP = /^(\([\s\S]*\))\s*\^\s*([+\-−]?\d+)$/u;
const RESULT_COMPOUND = new RegExp(`^(\\s*=\\s*)([+\\-−]?${NUMBER}\\s*${UNIT}/${UNIT})(?![A-Za-z0-9µ°^/])`, 'u');
const RESULT_START = new RegExp(`^(\\s*=\\s*)([+\\-−]?\\d(?:${SCI_TIMES}|${NOT_BARE})*)`, 'u');
const NUMBER_HEAD = new RegExp(`^([+\\-−]?${NUMBER})\\s*([\\s\\S]*)$`, 'u');

/**
 * Offset of the first occurrence of a single ASCII char at paren depth
 * zero, or null.
 *
 * @param {string} s
 * @param {string} needle single character
 * @returns {?number}
 */
const findTopLevel = (s, needle) => {
    let depth = 0;
    for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (c === '(') {
            depth++;
        } else if (c === ')') {
            depth = Math.max(0, depth - 1);
        } else if (depth === 0 && c === needle) {
            return i;
        }
    }
    return null;
};

/**
 * Whether the multiply sign of length len at i joins the halves of a
 * scientific-notation number, "6.022 × 10^23".
 *
 * @param {string} s
 * @param {number} i
 * @param {number} len
 * @returns {boolean}
 */
const isSciTimes = (s, i, len) => {
    const before = s.slice(0, i).replace(/\s+$/u, '');
    if (before === '' || !/[\d.]$/.test(before)) {
        return false;
    }
    return /^\s*10\s*\^/.test(s.slice(i + len));
};

/**
 * Whether the separator at i is a middle dot inside a unit, "J·s".
 *
 * @param {string} s
 * @param {number} i
 * @param {number} len
 * @returns {boolean}
 */
const isUnitDot = (s, i, len) => ['·', '⋅', '∙'].includes(s.substr(i, len))
    && /[A-Za-zµ°]$/u.test(s.slice(0, i)) && /^[A-Za-zµ°]/u.test(s.slice(i + len));

/**
 * If a multiplicative separator starts at offset i, its length, else 0.
 * ×, *, ·, ⋅, ∙ stand alone; an "x"/"X" counts only when flanked by
 * whitespace or a parenthesis on both sides (") x (", ")x(", " x(").
 *
 * @param {string} s
 * @param {number} i
 * @returns {number}
 */
const separatorLengthAt = (s, i) => {
    let len = 0;
    for (const sep of SEP_CHARS) {
        if (s.substr(i, sep.length) === sep) {
            len = sep.length;
            break;
        }
    }
    if (len === 0 && (s[i] === 'x' || s[i] === 'X')
            && i > 0 && (/\s/.test(s[i - 1]) || s[i - 1] === ')')
            && i + 1 < s.length && (/\s/.test(s[i + 1]) || s[i + 1] === '(')) {
        len = 1;
    }
    if (len > 0 && (isSciTimes(s, i, len) || isUnitDot(s, i, len))) {
        return 0;
    }
    return len;
};

/**
 * Split on the multiplicative separator at paren depth zero. Empty
 * pieces are dropped.
 *
 * @param {string} s
 * @returns {string[]}
 */
const splitTerms = (s) => {
    const terms = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (c === '(') {
            depth++;
            continue;
        }
        if (c === ')') {
            depth = Math.max(0, depth - 1);
            continue;
        }
        if (depth !== 0) {
            continue;
        }
        const sepLen = separatorLengthAt(s, i);
        if (sepLen > 0) {
            terms.push(s.slice(start, i).trim());
            i += sepLen - 1;
            start = i + 1;
        }
    }
    terms.push(s.slice(start).trim());
    return terms.filter((t) => t !== '');
};

/**
 * Whether the whole string is one balanced "( ... )" group.
 *
 * @param {string} s
 * @returns {boolean}
 */
const isWrapped = (s) => {
    if (s.length < 2 || s[0] !== '(' || s[s.length - 1] !== ')') {
        return false;
    }
    let depth = 0;
    for (let i = 0; i < s.length; i++) {
        if (s[i] === '(') {
            depth++;
        } else if (s[i] === ')') {
            depth--;
            if (depth === 0) {
                return i === s.length - 1;
            }
        }
    }
    return false;
};

/**
 * Split a spaceless run like "gH2" into [unit, label] via the known-unit
 * list, longest prefix first, or null if no known unit is a prefix.
 *
 * @param {string} run
 * @returns {?string[]}
 */
const splitKnownUnit = (run) => {
    for (const unit of KNOWN_UNITS) {
        // The rest must look like a label or a power, not more of a word
        // ("mi" is miles, not "m" + "i").
        if (run.startsWith(unit) && !/^[a-z]/.test(run.slice(unit.length))) {
            return [unit, run.slice(unit.length).trim()];
        }
    }
    return null;
};

/**
 * Parse a "value? unit? label?" quantity slot, or null if it is empty.
 *
 * @param {string} slot
 * @returns {?{value: string, unit: string, label: string}}
 */
const parseQuantity = (slot) => {
    slot = slot.trim();
    if (slot === '') {
        return null;
    }

    let value = '';
    let rest = slot;
    const m = slot.match(NUMBER_HEAD);
    if (m) {
        value = m[1].trim();
        rest = m[2].trim();
    }

    let unit = '';
    let label = '';
    if (rest !== '') {
        const rm = rest.match(/^(\S+)\s+([\s\S]*)$/);
        if (rm) {
            unit = rm[1];
            label = rm[2].trim();
        } else if (rest.includes('/') || UNIT_DOT_RE.test(rest)) {
            unit = rest;
        } else {
            const split = splitKnownUnit(rest);
            if (split) {
                [unit, label] = split;
                if (/^\^[+\-−]?\d+$/u.test(label) || (/^\d+$/.test(label) && LENGTH_UNITS.includes(unit))) {
                    unit += label;
                    label = '';
                }
            } else {
                unit = rest;
            }
        }
    }

    if (value === '' && unit === '' && label === '') {
        return null;
    }
    return {value, unit, label};
};

/**
 * Recursively reduce a term to zero or more bare / factor items,
 * flattening pure grouping parentheses like "(a x (b/c))".
 *
 * @param {string} term
 * @param {object[]} out
 */
const flattenTerm = (term, out) => {
    let s = term.trim();
    let wrapped = false;
    while (isWrapped(s)) {
        s = s.slice(1, -1).trim();
        wrapped = true;
    }
    if (s === '') {
        return;
    }

    // A factor raised to a power, "(100 cm / 1 m)^3".
    const pm = s.match(POWERED_GROUP);
    if (pm && isWrapped(pm[1])) {
        const inner = pm[1].slice(1, -1).trim();
        const islash = findTopLevel(inner, '/');
        if (islash === null || splitTerms(inner).length !== 1) {
            out.push({type: 'invalid'});
            return;
        }
        out.push({
            type: 'factor',
            num: inner.slice(0, islash).trim(),
            den: inner.slice(islash + 1).trim(),
            power: pm[2].replace(/^\+/, '').replace('−', '-'),
        });
        return;
    }

    const parts = splitTerms(s);
    if (parts.length > 1) {
        parts.forEach((part) => flattenTerm(part, out));
        return;
    }

    // A given quantity with a compound unit, "65 mi/h" = "65 mi" over "1 h".
    // In brackets, "(-6.01 kJ/mol)", it stays a conversion factor.
    const cm = wrapped ? null : s.match(COMPOUND_TERM);
    if (cm) {
        out.push({type: 'bare', str: `${cm[1]} ${cm[2]}`, den: `1 ${cm[3]}`});
        return;
    }

    const slash = findTopLevel(s, '/');
    if (slash !== null) {
        out.push({type: 'factor', num: s.slice(0, slash).trim(), den: s.slice(slash + 1).trim(), power: ''});
        return;
    }

    out.push({type: 'bare', str: s});
};

/**
 * Whether a flattened term has a slot that cannot be a quantity: an "=" inside
 * it means a formula or prose, "(h = 6.626 ...)", and a slot opening with a
 * bracket, "L·atm/(mol·K)", is not a quantity either.
 *
 * @param {object} item
 * @returns {boolean}
 */
const hasBadSlot = (item) => ['str', 'num', 'den'].some((key) => item[key] !== undefined
    && (item[key].includes('=') || item[key].startsWith('(')));

/**
 * Parse a flattened "( a / b )" term as a conversion factor. A conversion
 * factor carries a unit on at least one side.
 *
 * @param {object} item
 * @returns {?object} {num, den, power}, or null if it is not a factor.
 */
const parseFactor = (item) => {
    const num = parseQuantity(item.num);
    const den = parseQuantity(item.den);
    const hasUnit = (q) => q.unit !== '' || q.label !== '';
    if (num === null || den === null || (!hasUnit(num) && !hasUnit(den))) {
        return null;
    }
    return {num, den, power: item.power};
};

/**
 * Validate an expression string. Returns a light tree on success (used
 * only as a truthy "this is a real expression" signal), or null.
 *
 * @param {string} expr
 * @returns {?object}
 */
const parseExpression = (expr) => {
    expr = expr.replace(/\s+/gu, ' ').trim();
    if (expr === '') {
        return null;
    }

    let resultStr = null;
    const eqPos = findTopLevel(expr, '=');
    if (eqPos !== null) {
        resultStr = expr.slice(eqPos + 1);
        expr = expr.slice(0, eqPos);
    }

    const flat = [];
    splitTerms(expr.trim()).forEach((term) => flattenTerm(term, flat));
    if (flat.length < 2) {
        return null;
    }

    let given = null;
    let givenDen = null;
    const factors = [];
    for (const item of flat) {
        if (item.type === 'invalid') {
            return null;
        }
        if (hasBadSlot(item)) {
            return null;
        }
        if (item.type === 'bare') {
            if (given !== null) {
                return null;
            }
            given = parseQuantity(item.str);
            if (item.den !== undefined) {
                givenDen = parseQuantity(item.den);
            }
        } else {
            const factor = parseFactor(item);
            if (factor === null) {
                return null;
            }
            factors.push(factor);
        }
    }
    // No bare given: a number-led first factor is the given as a fraction.
    if (given === null && factors.length > 0 && factors[0].num.value !== '') {
        const first = factors.shift();
        given = first.num;
        givenDen = first.den;
    }
    // The given starts with a number; "P1 × V1 / V2" is a formula.
    if (given === null || given.value === '' || factors.length === 0) {
        return null;
    }

    const result = (resultStr !== null && resultStr.trim() !== '') ? parseQuantity(resultStr) : null;
    return {given, givenDen, factors, result};
};

/**
 * All top-level (non-nested) "( ... )" groups as [open, close] pairs.
 *
 * @param {string} text
 * @returns {number[][]}
 */
const topLevelParenGroups = (text) => {
    const groups = [];
    let depth = 0;
    let open = 0;
    for (let i = 0; i < text.length; i++) {
        if (text[i] === '(') {
            if (depth === 0) {
                open = i;
            }
            depth++;
        } else if (text[i] === ')' && depth > 0) {
            depth--;
            if (depth === 0) {
                groups.push([open, i]);
            }
        }
    }
    return groups;
};

/**
 * Offset of the "(" matching the final ")" of s.
 *
 * @param {string} s
 * @returns {?number}
 */
const matchOpenParen = (s) => {
    let depth = 0;
    for (let i = s.length - 1; i >= 0; i--) {
        if (s[i] === ')') {
            depth++;
        } else if (s[i] === '(') {
            depth--;
            if (depth === 0) {
                return i;
            }
        }
    }
    return null;
};

/**
 * Offset of the ")" matching the leading "(" of s.
 *
 * @param {string} s
 * @returns {?number}
 */
const matchCloseParen = (s) => {
    let depth = 0;
    for (let i = 0; i < s.length; i++) {
        if (s[i] === '(') {
            depth++;
        } else if (s[i] === ')') {
            depth--;
            if (depth === 0) {
                return i;
            }
        }
    }
    return null;
};

/**
 * If the text before `start` ends with " SEP term", the offset where
 * that term begins, else null.
 *
 * @param {string} text
 * @param {number} start
 * @returns {?number}
 */
const matchTermLeft = (text, start) => {
    const head = text.slice(0, start);
    const sm = head.match(SEP_END);
    if (!sm) {
        return null;
    }
    const before = head.slice(0, head.length - sm[0].length).replace(/\s+$/u, '');
    if (before === '') {
        return null;
    }
    const pm = before.match(POWER_END);
    if (pm) {
        return matchOpenParen(before.slice(0, before.length - pm[0].length + 1));
    }
    if (before[before.length - 1] === ')' && !FORMULA_GROUP_END.test(before)) {
        return matchOpenParen(before);
    }
    const cm = before.match(COMPOUND_END);
    if (cm) {
        return before.length - cm[1].length;
    }
    const bm = before.match(BARE_END);
    if (bm && bm[1].replace(/\s+$/u, '') !== '') {
        return before.length - bm[1].length;
    }
    return null;
};

/**
 * If the text at `end` starts with " SEP term", the offset just past
 * that term, else null.
 *
 * @param {string} text
 * @param {number} end
 * @returns {?number}
 */
const matchTermRight = (text, end) => {
    const tail = text.slice(end);
    const sm = tail.match(SEP_START);
    if (!sm) {
        return null;
    }
    // A bare "x" (no whitespace before it in the match) is only an
    // operator when it butts against the previous factor's ")", not when
    // it is the tail of a bare quantity like "6x".
    if ((sm[0][0] === 'x' || sm[0][0] === 'X')) {
        const prev = end > 0 ? text[end - 1] : '';
        if (prev !== ')' && !/\s/.test(prev)) {
            return null;
        }
    }
    const afterSep = tail.slice(sm[0].length);
    const lead = afterSep.length - afterSep.replace(/^\s+/u, '').length;
    const rest = afterSep.replace(/^\s+/u, '');
    if (rest === '') {
        return null;
    }
    if (rest[0] === '(') {
        const rel = matchCloseParen(rest);
        if (rel === null) {
            return null;
        }
        let past = end + sm[0].length + lead + rel + 1;
        const pw = text.slice(past).match(POWER_START);
        if (pw) {
            past += pw[0].length;
        }
        return past;
    }
    const bm = rest.match(BARE_START);
    if (bm) {
        const run = bm[1].replace(/\s+$/u, '');
        if (run === '') {
            return null;
        }
        return end + sm[0].length + lead + run.length;
    }
    return null;
};

/**
 * Grow a [open, close] paren span outward across " SEP term" sequences
 * on both sides, then an optional trailing "= quantity".
 *
 * @param {string} text
 * @param {number} open
 * @param {number} close
 * @returns {number[]} [start, endExclusive]
 */
const expandAround = (text, open, close) => {
    let start = open;
    let end = close + 1;
    const pw = text.slice(end).match(POWER_START);
    if (pw) {
        end += pw[0].length;
    }

    for (let guard = 0; guard < 50; guard++) {
        const next = matchTermLeft(text, start);
        if (next === null || next >= start) {
            break;
        }
        start = next;
    }
    for (let guard = 0; guard < 50; guard++) {
        const next = matchTermRight(text, end);
        if (next === null || next <= end) {
            break;
        }
        end = next;
    }
    const tail = text.slice(end);
    const cm = tail.match(RESULT_COMPOUND);
    if (cm) {
        // "= 29.05 m/s" ends at the unit, so prose after it stays out.
        end += cm[1].length + cm[2].length;
    } else {
        const rm = tail.match(RESULT_START);
        if (rm) {
            // Sentence punctuation after a word stays outside ("0.500 mol.").
            // It also ends at a sentence or clause break ("kJ. A common slip").
            const clause = rm[2].split(/\.(?=\s+[A-Z])|[;!?]|,(?=\s)/u)[0];
            const run = clause.replace(/\s+$/u, '').replace(/(?<=[^\d\s])[.,;:]+$/u, '').replace(/\s+$/u, '');
            end += rm[1].length + run.length;
        }
    }
    return [start, end];
};

/**
 * Whether [aStart, aEnd) overlaps any already accepted result range.
 *
 * @param {number} aStart
 * @param {number} aEnd
 * @param {object[]} results
 * @returns {boolean}
 */
const intersects = (aStart, aEnd, results) => results.some((r) => aStart < r.end && aEnd > r.start);

/**
 * Locate every dimensional-analysis expression in a plain-text string.
 *
 * @param {string} text the text-node contents to scan.
 * @returns {Array<{start: number, end: number}>} ordered, non-overlapping.
 */
export const detectExpressions = (text) => {
    if (!text) {
        return [];
    }

    const results = [];

    DA_BLOCK.lastIndex = 0;
    let block;
    while ((block = DA_BLOCK.exec(text)) !== null) {
        if (parseExpression(block[2]) !== null) {
            results.push({start: block.index, end: block.index + block[0].length});
        }
    }

    for (const [open, close] of topLevelParenGroups(text)) {
        if (intersects(open, close + 1, results)) {
            continue;
        }
        if (findTopLevel(text.slice(open + 1, close), '/') === null) {
            continue;
        }
        const [rawStart, rawEnd] = expandAround(text, open, close);
        const raw = text.slice(rawStart, rawEnd);
        const start = rawStart + (raw.length - raw.replace(/^\s+/u, '').length);
        const src = raw.trim();
        if (src === '' || intersects(start, start + src.length, results)) {
            continue;
        }
        if (parseExpression(src) === null) {
            continue;
        }
        results.push({start, end: start + src.length});
    }

    results.sort((a, b) => a.start - b.start);

    const final = [];
    let prevEnd = -1;
    for (const r of results) {
        if (r.start <= prevEnd) {
            continue;
        }
        final.push(r);
        prevEnd = r.end - 1;
    }
    return final;
};
