import React, { useEffect, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Colors, FontSize, Radius } from '@/components/theme';
import SportSelector from '@/components/SportSelector';
import DevicePicker from '@/components/DevicePicker';
import { useLiveSession } from '@/features/live/LiveSessionContext';
import { useSettings } from '@/features/settings/SettingsContext';
import { showFixMaxHrAlert } from '@/features/settings/fixMaxHrAlert';
import {
  DEFAULT_MAX_HR,
  MAX_HR_MAX,
  MAX_HR_MIN,
  parseMaxHrInput,
  sanitizeMaxHrInput,
} from '@/domain/settings';
import { strings } from '@/strings';

export default function SettingsScreen() {
  const { sport, setSport } = useLiveSession();
  const { maxHr, setMaxHr, setMaxHrInputInvalid } = useSettings();
  const [maxHrInput, setMaxHrInput] = useState(String(maxHr));

  const parsed = parseMaxHrInput(maxHrInput);
  const maxHrValid = parsed !== null;

  // Share validity so the tab bar can block leaving Settings while the field is invalid.
  useEffect(() => {
    setMaxHrInputInvalid(!maxHrValid);
  }, [maxHrValid, setMaxHrInputInvalid]);

  // Android back button: stay on Settings until the value is fixed.
  useEffect(() => {
    if (maxHrValid) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      showFixMaxHrAlert(maxHr);
      return true;
    });
    return () => sub.remove();
  }, [maxHrValid, maxHr]);

  // Only digits can be typed; only values within the accepted range are saved.
  const onChangeMaxHr = (text: string) => {
    const clean = sanitizeMaxHrInput(text);
    setMaxHrInput(clean);
    const value = parseMaxHrInput(clean);
    if (value !== null) setMaxHr(value);
  };

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.container}>
      {/* Max HR */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{strings.settings.heartRate}</Text>
        <View style={styles.row}>
          <Text style={styles.label}>{strings.settings.maxHr}</Text>
          <View style={styles.inputWrap}>
            <TextInput
              style={[styles.input, !maxHrValid && styles.inputError]}
              value={maxHrInput}
              onChangeText={onChangeMaxHr}
              keyboardType="number-pad"
              maxLength={3}
              accessibilityLabel={strings.settings.maxHrA11y}
              placeholderTextColor={Colors.textSecondary}
            />
            <Text style={styles.inputUnit}>{strings.settings.unitBpm}</Text>
          </View>
        </View>
        {maxHrValid ? (
          <Text style={styles.hint}>{strings.settings.maxHrSaved(maxHr)}</Text>
        ) : (
          <Text style={styles.errorText} accessibilityLiveRegion="polite">
            {strings.settings.maxHrError(MAX_HR_MIN, MAX_HR_MAX)}
          </Text>
        )}
        <Text style={styles.hint}>{strings.settings.maxHrHint(DEFAULT_MAX_HR)}</Text>
      </View>

      {/* Default sport */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{strings.settings.defaultSport}</Text>
        <SportSelector value={sport} onChange={setSport} />
        <Text style={styles.hint}>{strings.settings.defaultSportHint}</Text>
      </View>

      {/* Devices */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{strings.settings.devices}</Text>
        <DevicePicker />
      </View>

      {/* App info */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{strings.settings.about}</Text>
        <Text style={styles.hint}>{strings.settings.aboutText}</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  container: {
    padding: 16,
    gap: 12,
  },
  section: {
    backgroundColor: Colors.card,
    borderRadius: Radius.md,
    padding: 16,
    gap: 10,
  },
  sectionTitle: {
    color: Colors.textPrimary,
    fontSize: FontSize.md,
    fontWeight: '700',
    marginBottom: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    color: Colors.textPrimary,
    fontSize: FontSize.md,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  input: {
    backgroundColor: Colors.background,
    color: Colors.textPrimary,
    fontSize: FontSize.md,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    width: 72,
    textAlign: 'center',
  },
  inputError: {
    borderColor: Colors.hrCoral,
  },
  inputUnit: {
    color: Colors.textSecondary,
    fontSize: FontSize.sm,
  },
  errorText: {
    color: Colors.hrCoral,
    fontSize: FontSize.sm,
  },
  hint: {
    color: Colors.textSecondary,
    fontSize: FontSize.sm,
    lineHeight: 20,
  },
});
