import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontSize, Radius } from './theme';
import { SPORTS } from '../domain/types';
import type { Sport } from '../domain/types';

interface SportSelectorProps {
  value: Sport;
  onChange: (sport: Sport) => void;
  disabled?: boolean;
}

export default function SportSelector({ value, onChange, disabled }: SportSelectorProps) {
  const [open, setOpen] = useState(false);
  const current = SPORTS.find(s => s.value === value);

  function handleSelect(sport: Sport) {
    onChange(sport);
    setOpen(false);
  }

  return (
    <>
      <Pressable
        style={[styles.trigger, disabled && styles.triggerDisabled]}
        onPress={() => !disabled && setOpen(true)}
        accessibilityLabel={`Sport: ${current?.label ?? value}. Tap to change.`}
        accessibilityRole="button"
      >
        <Text style={styles.triggerText}>{current?.label ?? value}</Text>
        <Ionicons
          name="chevron-down"
          size={16}
          color={disabled ? Colors.textSecondary : Colors.accent}
        />
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Select Sport</Text>
            <ScrollView>
              {SPORTS.map(sport => (
                <Pressable
                  key={sport.value}
                  style={[
                    styles.option,
                    sport.value === value && styles.optionSelected,
                  ]}
                  onPress={() => handleSelect(sport.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: sport.value === value }}
                >
                  <Text
                    style={[
                      styles.optionText,
                      sport.value === value && styles.optionTextSelected,
                    ]}
                  >
                    {sport.label}
                  </Text>
                  {sport.value === value && (
                    <Ionicons name="checkmark" size={18} color={Colors.accent} />
                  )}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.card,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  triggerDisabled: {
    opacity: 0.5,
  },
  triggerText: {
    color: Colors.textPrimary,
    fontSize: FontSize.md,
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.card,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    paddingBottom: 32,
    maxHeight: '75%',
  },
  handle: {
    width: 40,
    height: 4,
    backgroundColor: Colors.border,
    borderRadius: 2,
    alignSelf: 'center',
    marginVertical: 12,
  },
  sheetTitle: {
    color: Colors.textPrimary,
    fontSize: FontSize.lg,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 8,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  optionSelected: {
    backgroundColor: '#1A2A3A',
  },
  optionText: {
    color: Colors.textSecondary,
    fontSize: FontSize.md,
    flex: 1,
  },
  optionTextSelected: {
    color: Colors.textPrimary,
    fontWeight: '600',
  },
});
