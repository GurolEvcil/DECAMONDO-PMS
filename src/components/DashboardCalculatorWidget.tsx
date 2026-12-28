import { useState, type KeyboardEvent } from "react";
import { Calculator, Check, Copy, Delete } from "lucide-react";

type Operator = "+" | "-" | "*" | "/";

function calculate(left: number, right: number, op: Operator): number {
  switch (op) {
    case "+":
      return left + right;
    case "-":
      return left - right;
    case "*":
      return left * right;
    case "/":
      return right === 0 ? NaN : left / right;
  }
}

function formatDisplay(val: string): string {
  if (val === "Hata" || val === "NaN") return "Hata";
  if (val.endsWith(".")) {
    const numPart = Number(val.slice(0, -1));
    return Number.isFinite(numPart) ? `${numPart.toLocaleString("tr-TR")},` : val;
  }
  const n = Number(val);
  if (!Number.isFinite(n)) return "Hata";
  if (Math.abs(n) >= 1e12) return n.toExponential(4);
  const parts = val.split(".");
  if (parts.length === 2) {
    return `${Number(parts[0]).toLocaleString("tr-TR")},${parts[1].slice(0, 8)}`;
  }
  return n.toLocaleString("tr-TR", { maximumFractionDigits: 8 });
}

function normalizeResult(n: number): string {
  if (!Number.isFinite(n)) return "Hata";
  return String(Number(n.toPrecision(12)));
}

export default function DashboardCalculatorWidget() {
  const [display, setDisplay] = useState<string>("0");
  const [stored, setStored] = useState<number | null>(null);
  const [operator, setOperator] = useState<Operator | null>(null);
  const [waitingNext, setWaitingNext] = useState<boolean>(false);
  const [expression, setExpression] = useState<string>("");
  const [copied, setCopied] = useState<boolean>(false);

  const opSymbol = (op: Operator) =>
    op === "/" ? "÷" : op === "*" ? "×" : op;

  const inputDigit = (digit: string) => {
    if (display === "Hata") {
      setDisplay(digit);
      setStored(null);
      setOperator(null);
      setExpression("");
      setWaitingNext(false);
      return;
    }
    if (waitingNext) {
      setDisplay(digit);
      setWaitingNext(false);
      return;
    }
    setDisplay((prev) => (prev === "0" ? digit : prev.length < 14 ? prev + digit : prev));
  };

  const inputDot = () => {
    if (display === "Hata" || waitingNext) {
      setDisplay("0.");
      setWaitingNext(false);
      return;
    }
    if (!display.includes(".")) {
      setDisplay((prev) => `${prev}.`);
    }
  };

  const handleOperator = (nextOp: Operator) => {
    const currentVal = Number(display);
    if (!Number.isFinite(currentVal)) return;

    if (stored !== null && operator && !waitingNext) {
      const res = calculate(stored, currentVal, operator);
      const norm = normalizeResult(res);
      setDisplay(norm);
      if (norm === "Hata") {
        setStored(null);
        setOperator(null);
        setExpression("");
        setWaitingNext(true);
        return;
      }
      setStored(Number(norm));
      setExpression(`${formatDisplay(norm)} ${opSymbol(nextOp)}`);
    } else {
      setStored(currentVal);
      setExpression(`${formatDisplay(display)} ${opSymbol(nextOp)}`);
    }
    setOperator(nextOp);
    setWaitingNext(true);
  };

  const handleEquals = () => {
    if (stored === null || !operator) return;
    const currentVal = Number(display);
    if (!Number.isFinite(currentVal)) return;
    const res = calculate(stored, currentVal, operator);
    const norm = normalizeResult(res);
    setExpression(`${formatDisplay(String(stored))} ${opSymbol(operator)} ${formatDisplay(display)} =`);
    setDisplay(norm);
    setStored(null);
    setOperator(null);
    setWaitingNext(true);
  };

  const handleClear = () => {
    setDisplay("0");
    setStored(null);
    setOperator(null);
    setWaitingNext(false);
    setExpression("");
  };

  const handleBackspace = () => {
    if (waitingNext || display === "Hata") {
      setDisplay("0");
      setWaitingNext(false);
      return;
    }
    setDisplay((prev) => (prev.length <= 1 || (prev.length === 2 && prev.startsWith("-")) ? "0" : prev.slice(0, -1)));
  };

  const handleToggleSign = () => {
    if (display === "0" || display === "Hata") return;
    setDisplay((prev) => (prev.startsWith("-") ? prev.slice(1) : `-${prev}`));
  };

  const handlePercent = () => {
    const val = Number(display);
    if (!Number.isFinite(val)) return;
    const next = stored !== null ? (stored * val) / 100 : val / 100;
    setDisplay(normalizeResult(next));
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(display.replace(".", ","));
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key >= "0" && e.key <= "9") {
      e.preventDefault();
      inputDigit(e.key);
    } else if (e.key === "." || e.key === ",") {
      e.preventDefault();
      inputDot();
    } else if (e.key === "+" || e.key === "-" || e.key === "*" || e.key === "/") {
      e.preventDefault();
      handleOperator(e.key);
    } else if (e.key === "Enter" || e.key === "=") {
      e.preventDefault();
      handleEquals();
    } else if (e.key === "Backspace") {
      e.preventDefault();
      handleBackspace();
    } else if (e.key === "Escape") {
      e.preventDefault();
      handleClear();
    } else if (e.key === "%") {
      e.preventDefault();
      handlePercent();
    }
  };

  const btnBase =
    "h-9 rounded-lg text-xs font-extrabold font-mono transition active:scale-[0.96] cursor-pointer flex items-center justify-center border";
  const btnNum =
    `${btnBase} bg-white/[0.06] hover:bg-white/[0.12] border-white/10 text-slate-100`;
  const btnFn =
    `${btnBase} bg-slate-800/90 hover:bg-slate-700/90 border-slate-600/50 text-cyan-200`;
  const btnOp =
    `${btnBase} bg-cyan-500/20 hover:bg-cyan-500/35 border-cyan-400/35 text-cyan-200`;

  return (
    <div
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="bg-gradient-to-br from-[#0b1324] via-[#101c34] to-[#0a1120] text-slate-100 border border-cyan-400/25 rounded-xl p-4 shadow-lg flex flex-col gap-3 h-full focus:outline-none focus:ring-2 focus:ring-cyan-400/40"
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-cyan-400/15">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center">
            <Calculator className="w-4 h-4 text-cyan-300" />
          </div>
          <div>
            <h3 className="text-xs font-extrabold tracking-wider uppercase text-cyan-200">
              Hesap Makinesi
            </h3>
            <p className="text-[10px] text-slate-400">Klavye destekli hızlı hesap</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleCopy()}
          title="Sonucu kopyala"
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-400/25 text-[11px] font-bold text-cyan-200 cursor-pointer"
        >
          {copied ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? "Kopyalandı" : "Kopyala"}</span>
        </button>
      </div>

      <div className="rounded-xl bg-[#050a14] border border-cyan-400/20 px-3 py-2.5 text-right font-mono shadow-inner">
        <div className="text-[11px] text-cyan-300/70 min-h-[16px] truncate">
          {expression || "\u00A0"}
        </div>
        <div className="text-2xl font-black tabular-nums text-white tracking-tight truncate">
          {formatDisplay(display)}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-1.5 mt-auto">
        <button type="button" onClick={handleClear} className={`${btnBase} bg-rose-500/20 hover:bg-rose-500/35 border-rose-400/35 text-rose-200`}>
          C
        </button>
        <button type="button" onClick={handleBackspace} className={btnFn} aria-label="Sil">
          <Delete className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={handlePercent} className={btnFn}>
          %
        </button>
        <button type="button" onClick={() => handleOperator("/")} className={btnOp}>
          ÷
        </button>

        <button type="button" onClick={() => inputDigit("7")} className={btnNum}>7</button>
        <button type="button" onClick={() => inputDigit("8")} className={btnNum}>8</button>
        <button type="button" onClick={() => inputDigit("9")} className={btnNum}>9</button>
        <button type="button" onClick={() => handleOperator("*")} className={btnOp}>×</button>

        <button type="button" onClick={() => inputDigit("4")} className={btnNum}>4</button>
        <button type="button" onClick={() => inputDigit("5")} className={btnNum}>5</button>
        <button type="button" onClick={() => inputDigit("6")} className={btnNum}>6</button>
        <button type="button" onClick={() => handleOperator("-")} className={btnOp}>−</button>

        <button type="button" onClick={() => inputDigit("1")} className={btnNum}>1</button>
        <button type="button" onClick={() => inputDigit("2")} className={btnNum}>2</button>
        <button type="button" onClick={() => inputDigit("3")} className={btnNum}>3</button>
        <button type="button" onClick={() => handleOperator("+")} className={btnOp}>+</button>

        <button type="button" onClick={handleToggleSign} className={btnFn}>±</button>
        <button type="button" onClick={() => inputDigit("0")} className={btnNum}>0</button>
        <button type="button" onClick={inputDot} className={btnNum}>,</button>
        <button
          type="button"
          onClick={handleEquals}
          className={`${btnBase} bg-cyan-400 hover:bg-cyan-300 border-cyan-300 text-slate-950 font-black`}
        >
          =
        </button>
      </div>
    </div>
  );
}
