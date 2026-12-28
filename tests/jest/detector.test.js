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
 * Unit tests for the tiny_dimanalysis expression detector. Mirrors the
 * PHP filter_dimanalysis\local\parser_test cases so the editor highlight
 * and the display-time render agree on what is an expression.
 *
 * @module      tiny_dimanalysis/tests/jest/detector_test
 * @copyright   2026 Moodle
 * @license     http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import {detectExpressions} from '../../amd/src/detector';

/**
 * The literal substrings the detector claims in `text`.
 *
 * @param {string} text
 * @returns {string[]}
 */
const hits = (text) => detectExpressions(text).map((h) => text.slice(h.start, h.end));

describe('detectExpressions', () => {
    it('finds a three-factor chain inside prose', () => {
        const text = 'At STP: 5 L x (1 mol / 22.4 L) x (46 g / 1 mol) of ethanol.';
        expect(hits(text)).toEqual(['5 L x (1 mol / 22.4 L) x (46 g / 1 mol)']);
    });

    it('finds a nested, fully grouped chain', () => {
        const text = '(2.4 g H2 x (1 mol / 1.008 g)) x (6.02E23 molecules / 1 mol)';
        expect(hits(text)).toEqual([text]);
    });

    it('finds an explicit [da] block including its markers', () => {
        const text = 'ans: [da] 2 mol x (58.44 g / 1 mol) = 116.9 g [/da] ok';
        expect(hits(text)).toEqual(['[da] 2 mol x (58.44 g / 1 mol) = 116.9 g [/da]']);
    });

    it('accepts a glued ")x(" between factors', () => {
        const text = 'time: 1200 s x (1 min / 60 s)x(1 hr / 60 min) elapsed';
        expect(hits(text)).toEqual(['1200 s x (1 min / 60 s)x(1 hr / 60 min)']);
    });

    it('does not run into leading sentence text', () => {
        const text = 'Given this: 5 L x (1 mol / 22.4 L)';
        expect(hits(text)).toEqual(['5 L x (1 mol / 22.4 L)']);
    });

    it('ignores plain fractions and prose', () => {
        expect(detectExpressions('Mix a 3/4 to 1/2 ratio (see p. 3).')).toEqual([]);
        expect(detectExpressions('nothing to see here')).toEqual([]);
    });

    it('ignores a lone parenthesised fraction with no given quantity', () => {
        expect(detectExpressions('the ratio (1 mol / 22.4 L) at STP')).toEqual([]);
    });

    it('ignores a chain with no conversion factor', () => {
        expect(detectExpressions('5 L x 3 mol x 2 g')).toEqual([]);
    });

    it('handles empty and whitespace input', () => {
        expect(detectExpressions('')).toEqual([]);
        expect(detectExpressions('   ')).toEqual([]);
    });

    it('returns ordered, non-overlapping ranges for two expressions', () => {
        const text = 'A 5 L x (1 mol / 22.4 L) and B 2 mol x (18 g / 1 mol) done';
        const found = detectExpressions(text);
        expect(found).toHaveLength(2);
        expect(found[0].end).toBeLessThanOrEqual(found[1].start);
        expect(hits(text)).toEqual(['5 L x (1 mol / 22.4 L)', '2 mol x (18 g / 1 mol)']);
    });

    it('finds a given quantity with a compound unit', () => {
        const chain = '65 mi/h × (1.609 km / 1 mi) × (1000 m / 1 km) × (1 h / 3600 s) = 29.05 m/s';
        expect(hits(`The whole chain: ${chain}`)).toEqual([chain]);
        const perMol = '196.97 g/mol × (1 mol / 6.022E23 atoms) = 3.271E-22 g per atom';
        expect(hits(perMol)).toEqual([perMol]);
    });

    it('finds a given written as a leading number-led fraction', () => {
        const chain = '(65 mi / 1 h) × (1.609 km / 1 mi) × (1000 m / 1 km) × (1 h / 3600 s) = 29.05 m/s';
        expect(hits(chain)).toEqual([chain]);
    });

    it('leaves prose ratios alone', () => {
        expect(detectExpressions('V2 = V1 × (P1 / P2) × (T2 / T1)')).toEqual([]);
        expect(detectExpressions('(P1 / P2) × (T2 / T1)')).toEqual([]);
    });

    it('does not swallow a slash word in running prose', () => {
        expect(hits('The density is 0.788 g/mL. A common slip is 5 L × (1 mol / 22.4 L) here.'))
            .toEqual(['5 L × (1 mol / 22.4 L)']);
        expect(hits('So 2.00 mol × (46.07 g / 1 mol) = 92.1 g/mol. A common slip is to stop.'))
            .toEqual(['2.00 mol × (46.07 g / 1 mol) = 92.1 g/mol']);
        expect(detectExpressions('The density is 0.788 g/mL. A common slip × (1 mol / 2 g)')).toEqual([]);
    });

    it('reads "a × 10^n" as one number', () => {
        const chain = '1.20 × 10^24 atoms × (1 mol / 6.022 × 10^23 atoms) = 1.99 mol He';
        expect(hits(chain)).toEqual([chain]);
        const molecules = '0.313 mol H2O × (6.022 × 10^23 molecules / 1 mol) = 1.88 × 10^23 molecules H2O';
        expect(hits(`Moles to molecules: ${molecules}`)).toEqual([molecules]);
    });

    it('accepts a U+2212 minus and a bare power of ten', () => {
        expect(hits('The question asks for nanometers, so convert: 5.00 × 10^−7 m × (10^9 nm / 1 m) = 500. nm.'))
            .toEqual(['5.00 × 10^−7 m × (10^9 nm / 1 m) = 500. nm']);
        expect(hits('5.00 x 10^-7 m x (10^9 nm / 1 m)')).toEqual(['5.00 x 10^-7 m x (10^9 nm / 1 m)']);
    });

    it('finds a chain with a power on a factor', () => {
        const chain = '2.5 m^3 × (100 cm / 1 m)^3 × (1 mL / 1 cm^3) × (1 L / 1000 mL) = 2.5E3 L';
        expect(hits(`The whole chain: ${chain}`)).toEqual([chain]);
        expect(hits('2.5 m3 × (100 cm / 1 m)^3 × (1 mL / 1 cm3)')).toEqual(['2.5 m3 × (100 cm / 1 m)^3 × (1 mL / 1 cm3)']);
    });

    it('leaves ordinary arithmetic and formulas alone', () => {
        expect(detectExpressions('(a) The equation is doubled: 2 × (−890 kJ) = −1780 kJ.')).toEqual([]);
        expect(detectExpressions('PV = (m / M) × RT')).toEqual([]);
        expect(detectExpressions('E = (6.626 × 10^−34 J·s) × (3.00 × 108 m/s) / (5.00 × 10^−7 m)')).toEqual([]);
        expect(detectExpressions('Percent ionization = 100% × (1.3 × 10^−3 / 0.100) = 1.3%.')).toEqual([]);
        expect(detectExpressions('Check: (6.3 × 10^−4 / 0.20) × 100% = 0.32%')).toEqual([]);
    });

    it('keeps an Xe label and a formula group in the given', () => {
        expect(hits('So 14.1 mol Xe × (6.022E23 atoms / 1 mol) = 8.49E24 atoms'))
            .toEqual(['14.1 mol Xe × (6.022E23 atoms / 1 mol) = 8.49E24 atoms']);
        expect(hits('Ratio: 0.931 mol Ba(OH)2 × (2 mol H2O / 1 mol Ba(OH)2) = 1.86 mol H2O'))
            .toEqual(['0.931 mol Ba(OH)2 × (2 mol H2O / 1 mol Ba(OH)2) = 1.86 mol H2O']);
    });

    it('keeps a bracketed compound unit as a factor', () => {
        expect(hits('q = 0.500 mol × (−6.01 kJ/mol) = −3.01 kJ')).toEqual(['0.500 mol × (−6.01 kJ/mol) = −3.01 kJ']);
    });

    it('ignores unitless ratios', () => {
        expect(detectExpressions('Check: (0.014 / 0.50) × 100% = 2.8%, which is less than 5%')).toEqual([]);
        expect(detectExpressions('0.080 M/s × (2/4) = 0.040 M/s consumed.')).toEqual([]);
    });

    it('treats a middle dot inside a unit as part of the unit', () => {
        expect(detectExpressions('What is the energy of one photon of 500. nm light? (h = 6.626 × 10^−34 J·s, c = 3.00 × 10^8 m/s)'))
            .toEqual([]);
        expect(detectExpressions('Find it. (h = 6.626 × 10^−34 J·s, c = 3.00 × 10^8 m/s, NA = 6.022 × 10^23 mol^−1)'))
            .toEqual([]);
        expect(detectExpressions("Here h is Planck's constant, h = 6.626 × 10^−34 J·s. A packet of light (a photon) has energy."))
            .toEqual([]);
        expect(hits('2.0 L·atm × (101.3 J / 1 L·atm) = 203 J')).toEqual(['2.0 L·atm × (101.3 J / 1 L·atm) = 203 J']);
    });

    it('ignores a formula with subscripted symbols', () => {
        expect(detectExpressions('Boyle: (P1V1 = P2V2, so P2 = P1 × V1 / V2)')).toEqual([]);
    });

    it('stops the result at a sentence break', () => {
        const text = 'q = 0.277 mol × (−40.7 kJ/mol) = −11.3 kJ. A common slip here is to use +40.7 kJ/mol and call it heat absorbed.';
        expect(hits(text)).toEqual(['0.277 mol × (−40.7 kJ/mol) = −11.3 kJ']);
        expect(hits('So 2 mol × (18 g / 1 mol) = 36 g, which is right.')).toEqual(['2 mol × (18 g / 1 mol) = 36 g']);
    });

    it('still finds word factors after a percentage', () => {
        expect(hits('% = 100% × (actual yield / theoretical yield)')).toEqual(['100% × (actual yield / theoretical yield)']);
    });

    it('ignores a gas-law substitution', () => {
        expect(detectExpressions('Substitute: n = (2.00 atm × 5.00 L) / (0.08206 L·atm/(mol·K) × 300. K) = 10.0 / 24.6 = 0.406 mol.'))
            .toEqual([]);
        expect(detectExpressions('n = PV / RT = (1.00 atm × 11.2 L) / (0.08206 L·atm/(mol·K) × 273 K) = 0.500 mol.'))
            .toEqual([]);
    });
});
