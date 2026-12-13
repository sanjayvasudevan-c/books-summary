import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { AnswerPart, AskResponse, ChipAction, needsConfirm } from '../../services/assistantClient';

export interface AnswerViewProps {
  resp: AskResponse;
  /** Plain actions (navigation, re-ask). */
  onAction: (a: ChipAction) => void;
  /** Called only after the student confirms a write action (request a book, add a stage). */
  onConfirm: (a: ChipAction) => void;
}

const Part: React.FC<{ part: AnswerPart; onAction: (a: ChipAction) => void }> = ({ part, onAction }) => {
  if (part.type === 'text') return <Text className="text-sm text-slate-900 mb-2">{part.text}</Text>;
  if (part.type === 'quote') {
    return (
      <View className="border-l-2 border-slate-300 pl-3 mb-2">
        <Text className="text-xs text-slate-500">{part.label}</Text>
        <Text className="text-sm text-slate-800">{part.text}</Text>
      </View>
    );
  }
  if (part.type === 'handoff') return null;
  return (
    <View className="mb-2">
      {part.items.map((it) => (
        <Pressable
          key={it.titleId}
          testID={`answer-title-${it.titleId}`}
          onPress={() => onAction({ type: 'open_title', titleId: it.titleId })}
          className="border border-slate-200 rounded-xl px-3 py-2 mb-1 bg-white"
        >
          <Text className="text-sm font-semibold text-slate-900">{it.title}</Text>
          <Text className="text-xs text-slate-500">
            {[it.authors, it.section ? `Section ${it.section}` : null, it.callNo].filter(Boolean).join(' · ')}
          </Text>
          {it.reason ? <Text className="text-xs text-slate-500">Matches: {it.reason}</Text> : null}
        </Pressable>
      ))}
    </View>
  );
};

/** Plain answer card shared by the assistant screen and the (flagged) LibrarianModal card. */
export const AnswerView: React.FC<AnswerViewProps> = ({ resp, onAction, onConfirm }) => {
  const [pending, setPending] = useState<{ label: string; action: ChipAction } | null>(null);
  return (
    <View testID="answer-view">
      {resp.answer.map((p, i) => (
        <Part key={i} part={p} onAction={onAction} />
      ))}
      <View className="flex-row flex-wrap">
        {resp.chips.map((c) => (
          <Pressable
            key={c.label + JSON.stringify(c.action)}
            testID={`chip-${c.action.type}`}
            onPress={() => (needsConfirm(c.action) ? setPending(c) : onAction(c.action))}
            className="px-3 py-1 mr-2 mb-2 rounded-full border border-slate-300"
          >
            <Text className="text-xs font-semibold text-slate-700">{c.label}</Text>
          </Pressable>
        ))}
      </View>
      {pending ? (
        <View testID="confirm-box" className="border border-amber-300 bg-amber-50 rounded-xl p-3 mb-2">
          <Text className="text-sm text-slate-900 mb-2">Confirm: {pending.label}?</Text>
          <View className="flex-row">
            <Pressable
              testID="confirm-yes"
              onPress={() => {
                const a = pending.action;
                setPending(null);
                onConfirm(a);
              }}
              className="px-3 py-1 mr-2 rounded-full bg-sky-600"
            >
              <Text className="text-xs font-semibold text-white">Confirm</Text>
            </Pressable>
            <Pressable testID="confirm-no" onPress={() => setPending(null)} className="px-3 py-1 rounded-full border border-slate-300">
              <Text className="text-xs font-semibold text-slate-700">Cancel</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
};
