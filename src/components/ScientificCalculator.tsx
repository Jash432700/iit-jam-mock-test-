import React, { useState } from 'react';
import { X, Delete } from 'lucide-react';
import { evaluate } from 'mathjs';

interface ScientificCalculatorProps {
  open: boolean;
  onClose: () => void;
}

function factorial(n: number): number {
  if (n < 0 || !Number.isInteger(n) || n > 170) return NaN;
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

export const ScientificCalculator: React.FC<ScientificCalculatorProps> = ({ open, onClose }) => {
  const [expr, setExpr] = useState('');
  const [display, setDisplay] = useState('0');
  const [memory, setMemory] = useState<number>(0);
  const [angleMode, setAngleMode] = useState<'rad' | 'deg'>('rad');

  if (!open) return null;

  const append = (token: string) => {
    setExpr((prev) => (prev === 'Error' ? token : prev + token));
  };

  const applyUnary = (fn: (x: number) => number, label: string) => {
    try {
      const target = expr.trim() ? evaluateSafe(expr) : Number(display);
      const out = fn(target);
      if (!Number.isFinite(out)) {
        setDisplay('Error');
        setExpr('');
        return;
      }
      const rounded = Math.round(out * 1e10) / 1e10;
      setDisplay(String(rounded));
      setExpr(String(rounded));
      void label;
    } catch {
      setDisplay('Error');
    }
  };

  const evaluateSafe = (raw: string): number => {
    let parsed = raw
      .replace(/π/g, 'pi')
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/√\(/g, 'sqrt(');
    if (angleMode === 'deg') {
      parsed = parsed
        .replace(/\bsin\(/g, 'sin((pi/180)*')
        .replace(/\bcos\(/g, 'cos((pi/180)*')
        .replace(/\btan\(/g, 'tan((pi/180)*');
    }
    const res = evaluate(parsed);
    if (typeof res !== 'number' || !Number.isFinite(res)) {
      throw new Error('Invalid');
    }
    return res;
  };

  const computeEquals = () => {
    if (!expr.trim()) return;
    try {
      const res = evaluateSafe(expr);
      const rounded = Math.round(res * 1e10) / 1e10;
      setDisplay(String(rounded));
      setExpr(String(rounded));
    } catch {
      setDisplay('Error');
    }
  };

  const clearAll = () => {
    setExpr('');
    setDisplay('0');
  };

  const backspace = () => {
    setExpr((prev) => prev.slice(0, -1));
  };

  const currentNumeric = () => {
    const val = Number(display);
    return Number.isFinite(val) ? val : 0;
  };

  return (
    <div
      className="fixed bottom-4 right-4 z-50 w-[332px] max-w-[calc(100vw-2rem)] bg-white border border-[#94A3B8] shadow-xl rounded-md overflow-hidden select-none"
      role="dialog"
      aria-label="Scientific Calculator"
    >
      <div className="flex items-center justify-between px-3 py-2 bg-[#1D4ED8] text-white">
        <span className="text-xs font-semibold tracking-wide">Scientific Calculator</span>
        <div className="flex items-center gap-2">
          <div className="flex bg-[#1E40AF] rounded p-0.5 text-[11px] font-mono">
            <button
              type="button"
              onClick={() => setAngleMode('rad')}
              className={`px-1.5 py-0.5 rounded ${angleMode === 'rad' ? 'bg-white text-[#1D4ED8] font-semibold' : 'text-blue-100'}`}
            >
              Rad
            </button>
            <button
              type="button"
              onClick={() => setAngleMode('deg')}
              className={`px-1.5 py-0.5 rounded ${angleMode === 'deg' ? 'bg-white text-[#1D4ED8] font-semibold' : 'text-blue-100'}`}
            >
              Deg
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close calculator"
            className="p-0.5 hover:bg-[#1E40AF] rounded transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="p-2.5 bg-[#F4F6F9] border-b border-[#D5DCE4]">
        <div className="flex items-center justify-between text-[10px] font-mono text-[#4B5563] mb-1">
          <span>{memory !== 0 ? `M: ${memory}` : ''}</span>
          <span className="uppercase">{angleMode}</span>
        </div>
        <div className="bg-white border border-[#CBD5E1] rounded px-2.5 py-1.5 text-right font-mono">
          <div className="text-xs text-[#64748B] truncate min-h-[16px]">{expr || ' '}</div>
          <div className="text-lg font-semibold text-[#111827] font-tabular truncate">{display}</div>
        </div>
      </div>

      <div className="p-2 grid grid-cols-5 gap-1.5 text-xs font-mono bg-white">
        <button type="button" onClick={() => setMemory(0)} className="py-2 bg-[#E9EEF4] hover:bg-[#DCE4EE] rounded text-[#111827]">MC</button>
        <button type="button" onClick={() => append(String(memory))} className="py-2 bg-[#E9EEF4] hover:bg-[#DCE4EE] rounded text-[#111827]">MR</button>
        <button type="button" onClick={() => setMemory((m) => m + currentNumeric())} className="py-2 bg-[#E9EEF4] hover:bg-[#DCE4EE] rounded text-[#111827]">M+</button>
        <button type="button" onClick={() => setMemory((m) => m - currentNumeric())} className="py-2 bg-[#E9EEF4] hover:bg-[#DCE4EE] rounded text-[#111827]">M-</button>
        <button type="button" onClick={clearAll} className="py-2 bg-[#FEE2E2] hover:bg-[#FECACA] text-[#991B1B] font-semibold rounded">C</button>

        <button type="button" onClick={() => append('sin(')} className="py-2 bg-[#F4F6F9] hover:bg-[#E2E8F0] rounded">sin</button>
        <button type="button" onClick={() => append('cos(')} className="py-2 bg-[#F4F6F9] hover:bg-[#E2E8F0] rounded">cos</button>
        <button type="button" onClick={() => append('tan(')} className="py-2 bg-[#F4F6F9] hover:bg-[#E2E8F0] rounded">tan</button>
        <button type="button" onClick={() => append('log(')} className="py-2 bg-[#F4F6F9] hover:bg-[#E2E8F0] rounded">ln</button>
        <button type="button" onClick={() => append('log10(')} className="py-2 bg-[#F4F6F9] hover:bg-[#E2E8F0] rounded">log</button>

        <button type="button" onClick={() => append('asin(')} className="py-2 bg-[#F4F6F9] hover:bg-[#E2E8F0] rounded">sin⁻¹</button>
        <button type="button" onClick={() => append('acos(')} className="py-2 bg-[#F4F6F9] hover:bg-[#E2E8F0] rounded">cos⁻¹</button>
        <button type="button" onClick={() => append('atan(')} className="py-2 bg-[#F4F6F9] hover:bg-[#E2E8F0] rounded">tan⁻¹</button>
        <button type="button" onClick={() => append('exp(')} className="py-2 bg-[#F4F6F9] hover:bg-[#E2E8F0] rounded">eˣ</button>
        <button type="button" onClick={() => append('^')} className="py-2 bg-[#F4F6F9] hover:bg-[#E2E8F0] rounded">xʸ</button>

        <button type="button" onClick={() => append('sqrt(')} className="py-2 bg-[#F4F6F9] hover:bg-[#E2E8F0] rounded">√x</button>
        <button type="button" onClick={() => applyUnary((x) => x * x, 'sq')} className="py-2 bg-[#F4F6F9] hover:bg-[#E2E8F0] rounded">x²</button>
        <button type="button" onClick={() => applyUnary((x) => 1 / x, 'inv')} className="py-2 bg-[#F4F6F9] hover:bg-[#E2E8F0] rounded">1/x</button>
        <button type="button" onClick={() => applyUnary(factorial, 'fact')} className="py-2 bg-[#F4F6F9] hover:bg-[#E2E8F0] rounded">n!</button>
        <button type="button" onClick={backspace} aria-label="Backspace" className="py-2 bg-[#E9EEF4] hover:bg-[#DCE4EE] rounded flex items-center justify-center">
          <Delete className="w-3.5 h-3.5" />
        </button>

        <button type="button" onClick={() => append('(')} className="py-2 bg-[#F4F6F9] hover:bg-[#E2E8F0] rounded">(</button>
        <button type="button" onClick={() => append('7')} className="py-2 bg-white border border-[#D5DCE4] hover:bg-[#F4F6F9] rounded font-semibold">7</button>
        <button type="button" onClick={() => append('8')} className="py-2 bg-white border border-[#D5DCE4] hover:bg-[#F4F6F9] rounded font-semibold">8</button>
        <button type="button" onClick={() => append('9')} className="py-2 bg-white border border-[#D5DCE4] hover:bg-[#F4F6F9] rounded font-semibold">9</button>
        <button type="button" onClick={() => append('÷')} className="py-2 bg-[#E9EEF4] hover:bg-[#DCE4EE] rounded font-semibold">÷</button>

        <button type="button" onClick={() => append(')')} className="py-2 bg-[#F4F6F9] hover:bg-[#E2E8F0] rounded">)</button>
        <button type="button" onClick={() => append('4')} className="py-2 bg-white border border-[#D5DCE4] hover:bg-[#F4F6F9] rounded font-semibold">4</button>
        <button type="button" onClick={() => append('5')} className="py-2 bg-white border border-[#D5DCE4] hover:bg-[#F4F6F9] rounded font-semibold">5</button>
        <button type="button" onClick={() => append('6')} className="py-2 bg-white border border-[#D5DCE4] hover:bg-[#F4F6F9] rounded font-semibold">6</button>
        <button type="button" onClick={() => append('×')} className="py-2 bg-[#E9EEF4] hover:bg-[#DCE4EE] rounded font-semibold">×</button>

        <button type="button" onClick={() => append('π')} className="py-2 bg-[#F4F6F9] hover:bg-[#E2E8F0] rounded">π</button>
        <button type="button" onClick={() => append('1')} className="py-2 bg-white border border-[#D5DCE4] hover:bg-[#F4F6F9] rounded font-semibold">1</button>
        <button type="button" onClick={() => append('2')} className="py-2 bg-white border border-[#D5DCE4] hover:bg-[#F4F6F9] rounded font-semibold">2</button>
        <button type="button" onClick={() => append('3')} className="py-2 bg-white border border-[#D5DCE4] hover:bg-[#F4F6F9] rounded font-semibold">3</button>
        <button type="button" onClick={() => append('-')} className="py-2 bg-[#E9EEF4] hover:bg-[#DCE4EE] rounded font-semibold">−</button>

        <button type="button" onClick={() => append('e')} className="py-2 bg-[#F4F6F9] hover:bg-[#E2E8F0] rounded">e</button>
        <button type="button" onClick={() => append('0')} className="py-2 bg-white border border-[#D5DCE4] hover:bg-[#F4F6F9] rounded font-semibold">0</button>
        <button type="button" onClick={() => append('.')} className="py-2 bg-white border border-[#D5DCE4] hover:bg-[#F4F6F9] rounded font-semibold">.</button>
        <button type="button" onClick={computeEquals} className="col-span-2 py-2 bg-[#15803D] hover:bg-[#166534] text-white font-semibold rounded">=</button>
      </div>
    </div>
  );
};
