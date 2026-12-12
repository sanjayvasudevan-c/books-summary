import React from 'react';
import { Pressable, Switch, Text, TextInput, View } from 'react-native';
import { FieldProps } from './types';
import { pathKey } from '../path';

const INPUT = 'bg-slate-100 text-slate-900 px-3 py-2 rounded-lg text-sm';
const chars = (s: string) => Array.from(s).length;

export const placeholderFor = (f: FieldProps['field']): string | undefined => {
  if (f.pattern === 'isoweek') return '2027-W01';
  if (f.pattern === 'hhmm') return '22:00';
  if (f.kind === 'date' || f.pattern === 'iso') return '2027-01-15 or 2027-01-15T10:00:00Z';
  if (f.kind === 'url' || f.kind === 'image' || f.kind === 'audio' || f.pattern === 'https') return 'https://';
  if (f.pattern === 'slug') return 'lowercase-with-dashes';
  return undefined;
};

/** text, longtext, markdown, url, image, audio, date: one text box (bigger for long kinds) with a counter when `max` is set. */
export const TextLikeField: React.FC<FieldProps> = ({ field, path, value, onChange, readOnly }) => {
  const s = typeof value === 'string' ? value : value === undefined || value === null ? '' : String(value);
  const long = field.kind === 'longtext' || field.kind === 'markdown';
  return (
    <View>
      <TextInput
        testID={`field-${pathKey(path)}`}
        value={s}
        onChangeText={(t) => onChange(t === '' ? undefined : t)}
        editable={!readOnly}
        multiline={long}
        autoCapitalize="none"
        placeholder={placeholderFor(field)}
        placeholderTextColor="#94a3b8"
        className={`${INPUT} ${long ? (field.kind === 'markdown' ? 'min-h-[160px]' : 'min-h-[80px]') : ''}`}
      />
      {field.max ? (
        <Text className={`text-[11px] mt-1 ${chars(s) > field.max ? 'text-red-600' : 'text-slate-400'}`}>{`${chars(s)}/${field.max}`}</Text>
      ) : null}
    </View>
  );
};

export const NumberField: React.FC<FieldProps> = ({ field, path, value, onChange, readOnly }) => (
  <TextInput
    testID={`field-${pathKey(path)}`}
    value={value === undefined || value === null ? '' : String(value)}
    onChangeText={(t) => {
      const n = Number(t);
      onChange(t.trim() === '' ? undefined : Number.isFinite(n) ? n : t);
    }}
    editable={!readOnly}
    keyboardType="numeric"
    placeholder={field.min !== undefined && field.max !== undefined ? `${field.min} to ${field.max}` : undefined}
    placeholderTextColor="#94a3b8"
    className={INPUT}
  />
);

export const BoolField: React.FC<FieldProps> = ({ path, value, onChange, readOnly }) => (
  <Switch testID={`field-${pathKey(path)}`} value={value === true} onValueChange={(v) => onChange(v)} disabled={readOnly} />
);

export const SelectField: React.FC<FieldProps> = ({ field, path, value, onChange, readOnly }) => (
  <View testID={`field-${pathKey(path)}`} className="flex-row flex-wrap">
    {(field.options ?? []).map((o) => {
      const on = value === o;
      return (
        <Pressable
          key={o}
          disabled={readOnly}
          accessibilityRole="button"
          accessibilityState={{ selected: on, disabled: !!readOnly }}
          onPress={() => onChange(o)}
          className={`px-3 py-1.5 mr-2 mb-2 rounded-full ${on ? 'bg-sky-600' : 'bg-slate-200'}`}
        >
          <Text className={`text-xs font-bold ${on ? 'text-white' : 'text-slate-700'}`}>{o}</Text>
        </Pressable>
      );
    })}
    {!field.required && value !== undefined && !readOnly ? (
      <Pressable onPress={() => onChange(undefined)} className="px-3 py-1.5 mb-2">
        <Text className="text-xs text-slate-500">Clear</Text>
      </Pressable>
    ) : null}
  </View>
);
