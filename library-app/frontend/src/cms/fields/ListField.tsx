import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { FieldProps } from './types';
import { FieldSpec } from '../types';
import { pathKey } from '../path';

const isPlain = (f: FieldSpec) => f.of?.length === 1 && f.of[0].key === '';

const Btn: React.FC<{ label: string; onPress: () => void; testID: string; disabled?: boolean }> = ({ label, onPress, testID, disabled }) => (
  <Pressable testID={testID} disabled={disabled} onPress={onPress} className={`px-2 py-1 mr-1 rounded bg-slate-200 ${disabled ? 'opacity-40' : ''}`}>
    <Text className="text-[11px] font-bold text-slate-700">{label}</Text>
  </Pressable>
);

/** Repeating group: add, remove and move items. An item is one value (plain list) or an object of sub-fields. */
export const ListField: React.FC<FieldProps> = ({ field, path, value, onChange, readOnly, renderField }) => {
  const items: unknown[] = Array.isArray(value) ? value : [];
  const plain = isPlain(field);
  const key = pathKey(path);
  const set = (next: unknown[]) => onChange(next.length ? next : undefined);
  const move = (i: number, d: number) => {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    set(next);
  };
  const canAdd = !readOnly && (field.maxItems === undefined || items.length < field.maxItems);
  return (
    <View testID={`field-${key}`}>
      {items.map((it, i) => (
        <View key={i} className="mb-3 p-2 rounded-lg border border-slate-200">
          <View className="flex-row items-center mb-2">
            <Text className="text-[11px] text-slate-500 flex-1">{`#${i + 1}`}</Text>
            {readOnly ? null : (
              <>
                <Btn testID={`up-${key}-${i}`} label="Up" disabled={i === 0} onPress={() => move(i, -1)} />
                <Btn testID={`down-${key}-${i}`} label="Down" disabled={i === items.length - 1} onPress={() => move(i, 1)} />
                <Btn testID={`remove-${key}-${i}`} label="Remove" onPress={() => set(items.filter((_, j) => j !== i))} />
              </>
            )}
          </View>
          {plain
            ? renderField(field.of![0], [...path, i], it, (v) => set(items.map((x, j) => (j === i ? v : x))))
            : (field.of ?? []).map((sub) => (
                <View key={sub.key} className="mb-2">
                  <Text className="text-xs font-bold text-slate-600 mb-1">{sub.label}</Text>
                  {renderField(sub, [...path, i, sub.key], (it as Record<string, unknown> | undefined)?.[sub.key], (v) => {
                    const obj = { ...((it as Record<string, unknown>) ?? {}) };
                    if (v === undefined) delete obj[sub.key];
                    else obj[sub.key] = v;
                    set(items.map((x, j) => (j === i ? obj : x)));
                  })}
                </View>
              ))}
        </View>
      ))}
      {canAdd ? (
        <Pressable testID={`add-${key}`} onPress={() => set([...items, plain ? '' : {}])} className="py-2 rounded-full bg-slate-100 items-center">
          <Text className="text-xs font-bold text-slate-700">{`+ Add ${field.label.toLowerCase()}`}</Text>
        </Pressable>
      ) : null}
    </View>
  );
};
