import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { FieldProps } from './types';
import { pathKey } from '../path';

/** tags, topicRefs and titleRefs: chips plus one text box. Refs suggest from the context sets when the client has them. */
export const TagsField: React.FC<FieldProps> = ({ field, path, value, onChange, ctx, readOnly }) => {
  const [text, setText] = useState('');
  const items: string[] = Array.isArray(value) ? (value as string[]) : [];
  const pool = field.kind === 'topicRefs' ? ctx?.topicSlugs : field.kind === 'titleRefs' ? ctx?.titleIds : null;
  const q = text.trim().toLowerCase();
  const suggestions = pool && q ? [...pool].filter((s) => s.toLowerCase().startsWith(q) && !items.includes(s)).sort().slice(0, 6) : [];
  const add = (raw: string) => {
    const next = raw.split(/[,\n]/).map((x) => x.trim()).filter((x) => x && !items.includes(x));
    if (next.length) onChange([...items, ...next]);
    setText('');
  };
  const remove = (i: number) => {
    const next = items.filter((_, j) => j !== i);
    onChange(next.length ? next : undefined);
  };
  const key = pathKey(path);
  return (
    <View>
      <View className="flex-row flex-wrap">
        {items.map((it, i) => (
          <Pressable
            key={`${it}-${i}`}
            testID={`chip-${key}-${i}`}
            disabled={readOnly}
            onPress={() => remove(i)}
            className="px-3 py-1.5 mr-2 mb-2 rounded-full bg-sky-100"
          >
            <Text className="text-xs font-bold text-sky-800">{readOnly ? it : `${it}  x`}</Text>
          </Pressable>
        ))}
      </View>
      {readOnly ? null : (
        <TextInput
          testID={`field-${key}`}
          value={text}
          onChangeText={(t) => (t.includes(',') || t.includes('\n') ? add(t) : setText(t))}
          onSubmitEditing={() => add(text)}
          onBlur={() => text.trim() && add(text)}
          autoCapitalize="none"
          placeholder={field.kind === 'tags' ? 'Type a tag, press enter' : 'Type to search, press enter to add'}
          placeholderTextColor="#94a3b8"
          className="bg-slate-100 text-slate-900 px-3 py-2 rounded-lg text-sm"
        />
      )}
      {suggestions.length ? (
        <View className="flex-row flex-wrap mt-2">
          {suggestions.map((s) => (
            <Pressable key={s} onPress={() => add(s)} className="px-3 py-1 mr-2 mb-2 rounded-full bg-slate-200">
              <Text className="text-xs text-slate-700">{s}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
};
