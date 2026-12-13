import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { CardBodyProps, Headline, Kicker } from './shared';

/** Tap the card to flip between the question and the answer. */
export const QuizCard: React.FC<CardBodyProps> = ({ card }) => {
  const [flipped, setFlipped] = useState(false);
  return (
    <View>
      <Kicker>{flipped ? 'ANSWER' : 'QUICK QUESTION'}</Kicker>
      <Pressable testID="quiz-flip" accessibilityRole="button" accessibilityLabel={flipped ? 'Show the question' : 'Show the answer'} onPress={() => setFlipped((f) => !f)}>
        <Headline>{flipped ? card.back ?? '' : card.front ?? card.headline}</Headline>
        <Text className="text-sm text-white/70 mt-6">{flipped ? 'Tap to see the question again' : 'Tap to flip'}</Text>
      </Pressable>
    </View>
  );
};
