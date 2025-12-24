import React from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
}

export const Input: React.FC<InputProps> = ({ label, className, ...props }) => {
  return (
    <div className="flex flex-col gap-2">
      <label className="text-xs uppercase tracking-wider font-bold text-cosmos-500/80 pl-1">{label}</label>
      <input
        className={`bg-white/60 border border-cosmos-200/50 rounded-xl px-5 py-3.5 text-cosmos-800 focus:outline-none focus:ring-2 focus:ring-cosmos-400/50 focus:bg-white transition-all placeholder:text-cosmos-400 font-medium ${className}`}
        {...props}
      />
    </div>
  );
};

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
    label: string;
    options: string[];
}

export const Select: React.FC<SelectProps> = ({ label, options, className, ...props }) => {
    return (
      <div className="flex flex-col gap-2">
        <label className="text-xs uppercase tracking-wider font-bold text-cosmos-500/80 pl-1">{label}</label>
        <div className="relative">
            <select
            className={`appearance-none w-full bg-white/60 border border-cosmos-200/50 rounded-xl px-5 py-3.5 text-cosmos-800 focus:outline-none focus:ring-2 focus:ring-cosmos-400/50 focus:bg-white transition-all font-medium ${className}`}
            {...props}
            >
            {options.map(opt => <option key={opt} value={opt}>{opt}</option>)}
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-cosmos-500">
                <svg className="h-4 w-4 fill-current" viewBox="0 0 20 20"><path d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"/></svg>
            </div>
        </div>
      </div>
    );
  };