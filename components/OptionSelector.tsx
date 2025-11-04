/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React from 'react';

export interface Option<T extends string> {
  value: T;
  label: React.ReactNode;
}

interface OptionSelectorProps<T extends string> {
  label: string;
  labelId: string;
  options: ReadonlyArray<Option<T>>;
  value: T;
  onChange: (value: T) => void;
  gridColsClass?: string;
  className?: string;
}

/**
 * A reusable component for selecting an option from a grid of buttons.
 * The selected option is visually highlighted.
 */
export const OptionSelector = <T extends string>({
  label,
  labelId,
  options,
  value,
  onChange,
  gridColsClass,
  className,
}: OptionSelectorProps<T>) => {
  return (
    <div className={className} role="group" aria-labelledby={labelId}>
      <label
        id={labelId}
        className="block text-sm font-medium text-gray-300 mb-2">
        {label}
      </label>
      <div className={`grid ${gridColsClass} gap-2`}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            className={`flex flex-col items-center justify-center p-2 rounded-lg transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-800 text-center ${
              value === option.value
                ? 'bg-purple-600 text-white font-semibold shadow-lg ring-2 ring-purple-500'
                : 'bg-gray-700/50 hover:bg-gray-700 text-gray-200'
            }`}
            aria-pressed={value === option.value}>
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
};
