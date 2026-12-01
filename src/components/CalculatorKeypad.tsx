import React from 'react';
import { Delete, Copy, Check } from 'lucide-react';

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
    <div className="rounded-[26px] border border-[#E5CFE3] bg-white/95 p-5 shadow-[0_10px_28px_rgba(139,77,128,0.07)]">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="min-w-0">
          <span className="block text-[11px] font-medium text-[#7C5A76]">Active Keypad Field</span>
          <span className="block text-xs font-semibold text-[#162B38] truncate">
            {activeField.label}
          </span>
        </div>
        <div className="px-2.5 py-1 rounded-lg bg-[#FDF7FC] border border-[#E7D4E5] font-mono text-xs font-semibold text-[#162B38] tabular-nums max-w-[120px] truncate">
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
            className="sticker-key min-h-[38px] rounded-xl bg-[#FDF7FC] border border-[#E7D4E5] hover:border-[#DB2777] hover:bg-[#FCEEF7] text-xs font-mono font-semibold text-[#162B38] tabular-nums whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#DB2777]"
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
              className="sticker-key min-h-[42px] rounded-xl bg-white border border-[#DFD8E8] hover:border-[#0D9488] hover:bg-[#EDF9F8] text-sm font-mono font-semibold text-[#162B38] tabular-nums focus-visible:outline-2 focus-visible:outline-[#0D9488]"
            >
              {key}
            </button>
          ))}
          <button
            type="button"
            onClick={onBackspace}
            aria-label="Backspace"
            className="sticker-key min-h-[42px] rounded-xl bg-white border border-[#DFD8E8] hover:border-[#DB2777] hover:bg-[#FDF2F8] flex items-center justify-center text-[#162B38] focus-visible:outline-2 focus-visible:outline-[#DB2777]"
          >
            <Delete className="w-4 h-4" />
          </button>
        </div>

        {/* Right Action Column */}
        <div className="col-span-1 flex flex-col gap-2">
          <button
            type="button"
            onClick={onClearField}
            className="sticker-key flex-1 min-h-[42px] rounded-xl bg-[#FDF2F8] border border-[#F3C9DF] hover:bg-[#FCE7F3] text-xs font-semibold text-[#B91C67] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#DB2777]"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={onCopyRecommended}
            disabled={!canCopy}
            className={`sticker-key flex-[2] min-h-[88px] rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1.5 px-2 transition-colors focus-visible:outline-2 focus-visible:outline-[#0D9488] ${
              canCopy
                ? 'bg-[#0D9488] border-[#0B7C72] hover:bg-[#0B7C72] text-white'
                : 'bg-[#EDEAF2] border-[#DFD8E8] text-[#7C8D96] cursor-not-allowed'
            }`}
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span className="whitespace-nowrap">{copied ? 'Copied' : 'Copy CRF'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
