import { describe, expect, it } from 'vitest'
import {
  appendToken,
  encloseExpressionInFunction,
  evaluateNumeric,
  formatExpressionInput,
  formatNumberForExpression,
  makeAnalysis,
  normalizeExpressionForMath,
  parseAssignment,
  resolveExpression,
  parseComplex,
  parseSimpleDivision,
  parseVector,
  tryEvaluate,
  displayExpression,
  toggleSign,
} from './mathEngine'

const expectNumber = (value: unknown, expected: number) => {
  expect(Number(value)).toBeCloseTo(expected, 10)
}

describe('math engine expression handling', () => {
  it('normalizes display glyphs, implicit multiplication, exponents, and fractions', () => {
    expect(normalizeExpressionForMath('2x + 3(x + 1)')).toBe('2*x+3*(x+1)')
    expect(normalizeExpressionForMath('π÷2')).toBe('pi/2')
    expect(normalizeExpressionForMath('x² - ⅒x')).toBe('x^2-(1/10)*x')
  })

  it('formats common typed math without changing the evaluated expression semantics', () => {
    expect(formatExpressionInput('x^2 - 1/10')).toBe('x² - ⅒')
    expect(formatExpressionInput('x^2 - 1/10x')).toBe('x² - 1/10x')
    expectNumber(tryEvaluate(formatExpressionInput('1/10x^2 - 4'), 'rad', { x: 10 }), 6)
  })

  it('respects standard order of operations during evaluation', () => {
    expectNumber(tryEvaluate('2 + 3 * 4', 'rad'), 14)
    expectNumber(tryEvaluate('(2 + 3) * 4', 'rad'), 20)
    expectNumber(tryEvaluate('2 * (3 + 4)', 'rad'), 14)
    expect(displayExpression('2 * (3 + 4)')).toBe('2 × (3 + 4)')
    expectNumber(tryEvaluate('10 - 6 / 3 + 2^3', 'rad'), 16)
    expectNumber(tryEvaluate('-2^2', 'rad'), -4)
    expectNumber(tryEvaluate('2^-3', 'rad'), 0.125)
    expectNumber(tryEvaluate('5!', 'rad'), 120)
  })

  it('formats evaluated numbers for continued expression input without float residue', () => {
    expect(formatNumberForExpression(Number(tryEvaluate('0.08 * 0.036', 'rad')))).toBe('0.00288')
    expect(formatNumberForExpression(Number(tryEvaluate('0.08 * 0.275', 'rad')))).toBe('0.022')
    expect(formatNumberForExpression(Number(tryEvaluate('0.3 - 0.1', 'rad')))).toBe('0.2')
  })

  it('evaluates calculator functions and angle modes', () => {
    expectNumber(tryEvaluate('sin(pi / 2)', 'rad'), 1)
    expectNumber(tryEvaluate('sin(30)', 'deg'), 0.5)
    expectNumber(tryEvaluate('nthRoot(-8, 3)', 'rad'), -2)
    expectNumber(tryEvaluate('log10(1000) + log2(8)', 'rad'), 6)
  })

  it('keeps keypad token appends predictable after edits', () => {
    expect(appendToken('0', '7')).toBe('7')
    expect(appendToken('7+', '*')).toBe('7*')
    expect(appendToken('-2045/', '-')).toBe('-2045/-')
    expect(appendToken('-2045/-', '1')).toBe('-2045/-1')
    expect(appendToken('7+', '.')).toBe('7+0.')
    expect(appendToken('7.2', '.')).toBe('7.2')
    expect(appendToken('x', '^2')).toBe('x^2')
    expect(appendToken('2^', '-')).toBe('2^-')
    expect(appendToken('2^-', '-')).toBe('2^-')
    expect(appendToken('2^-', '*')).toBe('2*')
    expect(appendToken('7*-', '/')).toBe('7/')
    expect(appendToken('7+-', '+')).toBe('7+')
    expect(appendToken('7+-', '-')).toBe('7+-')
    expect(appendToken('7-', '-')).toBe('7--')
    expectNumber(tryEvaluate(appendToken('7-', '-') + '5', 'rad'), 12)
    expect(appendToken('-18', '^2')).toBe('(-18)^2')
    expectNumber(tryEvaluate(appendToken('-18', '^2'), 'rad'), 324)
    expect(appendToken('2*-18', '^2')).toBe('2*(-18)^2')
  })

  it('wraps sign-toggled negative values so later powers use the displayed operand', () => {
    expect(toggleSign('18')).toBe('(-18)')
    expect(toggleSign('2*18')).toBe('2*(-18)')
    expect(toggleSign('(-18)')).toBe('18')
    expect(toggleSign('2*(-18)')).toBe('2*18')
    expect(toggleSign('1e6')).toBe('(-1e6)')
    expectNumber(tryEvaluate(appendToken(toggleSign('18'), '^2'), 'rad'), 324)
  })

  it('wraps the current term when applying a root function', () => {
    expect(encloseExpressionInFunction('9 + 7', 'sqrt')).toBe('9 + sqrt(7)')
    expect(encloseExpressionInFunction('2*-7', 'sqrt')).toBe('2*sqrt(-7)')
    expect(encloseExpressionInFunction('2 * (3 + 4)', 'sqrt')).toBe('2 * sqrt((3 + 4))')
    expect(encloseExpressionInFunction('2 + sin(30)', 'sqrt')).toBe('2 + sqrt(sin(30))')
    expect(encloseExpressionInFunction('27', 'cbrt')).toBe('cbrt(27)')
    expect(
      encloseExpressionInFunction('9 + 81', 'nthRoot', { closeExpression: false, suffix: ', ' }),
    ).toBe('9 + nthRoot(81, ')
    expect(encloseExpressionInFunction('0', 'sqrt')).toBe('sqrt(')
    expect(encloseExpressionInFunction('2^', 'sqrt')).toBe('2^sqrt(')
    expect(encloseExpressionInFunction('9+', 'sqrt')).toBe('9+sqrt(')
  })
})

describe('math object analysis', () => {
  it('solves roots and evaluates derivative transforms for functions', () => {
    const analysis = makeAnalysis('x^2 - 4', 'rad', 'fx', 'function')
    expect(analysis.kind).toBe('function2d')
    expect(analysis.rootAnalysis.kind).toBe('roots')
    expect(analysis.rootAnalysis.roots).toHaveLength(2)
    expect(analysis.rootAnalysis.roots[0]).toBeCloseTo(-2, 2)
    expect(analysis.rootAnalysis.roots[1]).toBeCloseTo(2, 2)

    const derivative = makeAnalysis('x^2 - 4', 'rad', 'fx', 'derivative')
    expect(derivative.activeExpression).not.toBe('x^2 - 4')
    expect(evaluateNumeric(derivative.activeExpression, 'rad', { x: 3 })).toBeCloseTo(6, 8)
  })

  it('recognizes ratio, vector, complex, 2D geometry, and 3D primitives', () => {
    expect(parseSimpleDivision('67/40')?.value).toBeCloseTo(1.675, 10)

    const vector = parseVector('<3, 4>', 'rad')
    expect(vector?.magnitude).toBeCloseTo(5, 10)

    const complex = parseComplex('3 + 4i')
    expect(complex?.magnitude).toBeCloseTo(5, 10)
    expect(complex?.conjugate).toBe('3 - 4i')

    const circle = makeAnalysis('circle(center=(2,3), r=4)', 'rad', 'auto', 'function')
    expect(circle.kind).toBe('geometry2d')
    expect(circle.geometry?.kind).toBe('circle')

    const hyperbola = makeAnalysis(formatExpressionInput('(x^2/20)-(y^2/30)=1'), 'rad', 'auto', 'function')
    expect(hyperbola.kind).toBe('geometry2d')
    expect(hyperbola.geometry?.kind).toBe('hyperbola')
    if (hyperbola.geometry?.kind === 'hyperbola') {
      expect(hyperbola.geometry.transverseAxis).toBe('x')
      expect(hyperbola.geometry.a).toBeCloseTo(Math.sqrt(20), 10)
      expect(hyperbola.geometry.b).toBeCloseTo(Math.sqrt(30), 10)
    }

    const verticalHyperbola = makeAnalysis('y^2/9 - x^2/16 = 1', 'rad', 'auto', 'function')
    expect(verticalHyperbola.kind).toBe('geometry2d')
    expect(verticalHyperbola.geometry?.kind).toBe('hyperbola')
    if (verticalHyperbola.geometry?.kind === 'hyperbola') {
      expect(verticalHyperbola.geometry.transverseAxis).toBe('y')
      expect(verticalHyperbola.geometry.a).toBeCloseTo(3, 10)
      expect(verticalHyperbola.geometry.b).toBeCloseTo(4, 10)
    }

    const sphere = makeAnalysis('sphere(center=(0,0,0), r=3)', 'rad', 'auto', 'function')
    expect(sphere.kind).toBe('primitive3d')
    expect(sphere.primitive3d?.kind).toBe('sphere')
  })
})

describe('powered function notation', () => {
  it('reads f^n(x) and f²(x) as (f(x))^n', () => {
    expect(normalizeExpressionForMath('ln^2(2)')).toBe('(ln(2))^2')
    expect(normalizeExpressionForMath('ln²(2)')).toBe('(ln(2))^2')
    expect(normalizeExpressionForMath('2ln^2(2)')).toBe('2*(ln(2))^2')
    expect(normalizeExpressionForMath('sin²(x)+cos²(x)')).toBe('(sin(x))^2+(cos(x))^2')
    expect(normalizeExpressionForMath('log^3(x+1)')).toBe('(log(x+1))^3')
    expect(normalizeExpressionForMath('ln^2(ln(3)+1)')).toBe('(ln(ln(3)+1))^2')
    expect(evaluateNumeric('sin²(0.7)+cos²(0.7)', 'rad')).toBeCloseTo(1, 12)
  })

  it('evaluates a Taylor-style sum with ln² terms', () => {
    const t = 2.28709385
    const expected = 4 + 4 * Math.log(2) * t + 2 * Math.log(2) ** 2 * t ** 2
    expect(evaluateNumeric('4+(4*ln(2))*2.28709385+(2ln^2(2))*(2.28709385)^2', 'rad'))
      .toBeCloseTo(expected, 10)
  })
})

describe('stored variables and ans', () => {
  it('recognises plain-name assignments but not equations or graph variables', () => {
    expect(parseAssignment('t = 2.28709385')).toEqual({ name: 't', body: '2.28709385' })
    expect(parseAssignment('rate=ln(2)')).toEqual({ name: 'rate', body: 'ln(2)' })
    expect(parseAssignment('y = x^2')).toBeNull()
    expect(parseAssignment('x^2 + y^2 = 9')).toBeNull()
    expect(parseAssignment('sphere(r=3)')).toBeNull()
    expect(parseAssignment('ln = 3')).toBeNull()
    expect(parseAssignment('ans = 3')).toBeNull()
  })

  it('substitutes stored values, including implicit products and ans', () => {
    const t = 2.28709385
    const scope = { t, ans: 10 }
    const expected = 4 + 4 * Math.log(2) * t + 2 * Math.log(2) ** 2 * t ** 2
    expect(evaluateNumeric(resolveExpression('4 + 4ln(2)t + 2ln²(2)t²', scope), 'rad'))
      .toBeCloseTo(expected, 10)
    expect(evaluateNumeric(resolveExpression('ans/2 + 2t', scope), 'rad')).toBeCloseTo(5 + 2 * t, 10)
    expect(evaluateNumeric(resolveExpression('u = 3t', scope), 'rad')).toBeCloseTo(3 * t, 10)
    expect(evaluateNumeric(resolveExpression('t^-1', { t: 4 }), 'rad')).toBeCloseTo(0.25, 12)
  })

  it('leaves expressions without stored names untouched', () => {
    expect(resolveExpression('<3, 4>', { t: 2 })).toBe('<3, 4>')
    expect(resolveExpression('sphere(r=3)', { t: 2 })).toBe('sphere(r=3)')
    expect(resolveExpression('1e5 + 2', { e: 3 })).toBe('1e5 + 2')
    expect(resolveExpression('x^2 - t', { t: 2 })).toBe('x^2-(2)')
  })
})
