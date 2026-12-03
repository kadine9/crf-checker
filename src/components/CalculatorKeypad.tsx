import React from 'react';
import { Delete, Copy, Check } from 'lucide-react';
import { WindowDots } from './MermaidDecor';

export interface ActiveFieldDescriptor {
  label: string;
  value: string;
}

interface CalculatorKeypadProps {
  activeField: ActiveFieldDescriptor;
  onDigit: (char: string) => void;
  onBackspace: () => void;
  onClearField: () => void;
  onNudgeTarget: (deltaKbps: number) => void;
  onCopyRecommended: () => void;
  copied: boolean;
  canCopy: boolean;
}

const DIGIT_KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '.'];

export const CalculatorKeypad: React.FC<CalculatorKeypadProps> = ({
  activeField,
  onDigit,
  onBackspace,
  onClearField,
  onNudgeTarget,
  onCopyRecommended,
  copied,
  canCopy,
}) => {
  return (
    <div className="pearl-window rounded-[28px] overflow-hidden">
      <div className="px-4 py-2.5 bg-gradient-to-r from-[#CDF4FA]/90 via-[#EFFCFE]/85 to-[#C4EFF8]/90 border-b border-white/80 flex items-center justify-between gap-2">
        <WindowDots />
        <span className="text-xs font-bold tracking-tight text-[#123B52]">Pearl Keypad</span>
        <span className="w-10" aria-hidden="true" />
      </div>

      <div className="p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="min-w-0">
            <span className="block text-[11px] font-medium text-[#356078]">
              Active Keypad Field
            </span>
            <span className="block text-xs font-semibold text-[#123B52] truncate">
              {activeField.label}
            </span>
          </div>
          <div className="px-2.5 py-1 rounded-xl border bg-white/85 border-[#9ADAE8] font-mono text-xs font-semibold text-[#123B52] tabular-nums max-w-[120px] truncate">
            {activeField.value || '0'}
          </div>
        </div>

        {/* Quick Target Bitrate Nudge Keys */}
        <div className="grid grid-cols-4 gap-2 mb-2.5">
          {[-50, -10, 10, 50].map((delta) => (
            <button
              key={delta}
              type="button"
              onClick={() => onNudgeTarget(delta)}
              className="sticker-key min-h-[38px] rounded-xl border bg-[#E8F9FC] border-[#A7E2EE] hover:bg-[#D5F4FA] text-xs font-mono font-semibold text-[#0E4F66] tabular-nums whitespace-nowrap"
              title={`Adjust Target Bitrate by ${delta > 0 ? `+${delta}` : delta} kbps`}
            >
              {delta > 0 ? `+${delta}` : delta}k
            </button>
          ))}
        </div>

        {/* Main Number Pad */}
        <div className="grid grid-cols-4 gap-2">
          <div className="col-span-3 grid grid-cols-3 gap-2">
            {DIGIT_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => onDigit(key)}
                className="sticker-key min-h-[42px] rounded-xl border bg-white/90 border-[#CBEAF2] hover:bg-[#EAFAFD] hover:border-[#49C5DA] text-sm font-mono font-semibold text-[#123B52] tabular-nums"
              >
                {key}
              </button>
            ))}
            <button
              type="button"
              onClick={onBackspace}
              aria-label="Backspace"
              className="sticker-key min-h-[42px] rounded-xl border bg-white/90 border-[#CBEAF2] hover:bg-[#EAFAFD] hover:border-[#49C5DA] flex items-center justify-center text-[#123B52]"
            >
              <Delete className="w-4 h-4" />
            </button>
          </div>

          {/* Right Action Column */}
          <div className="col-span-1 flex flex-col gap-2">
            <button
              type="button"
              onClick={onClearField}
              className="sticker-key flex-1 min-h-[42px] rounded-xl border bg-[#DCF5FA] border-[#9ADAE8] hover:bg-[#C6EEF7] text-xs font-semibold text-[#087187] whitespace-nowrap"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={onCopyRecommended}
              disabled={!canCopy}
              className={`flex-[2] min-h-[88px] rounded-xl text-xs font-semibold flex flex-col items-center justify-center gap-1.5 px-2 transition-all ${
                canCopy
                  ? 'glossy-cta-mermaid text-white'
                  : 'bg-white/60 border border-white/80 text-slate-400 cursor-not-allowed'
              }`}
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span className="whitespace-nowrap">{copied ? 'Copied' : 'Copy CRF'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
