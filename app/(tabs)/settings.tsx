import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Colors, FontSize, Radius } from '@/components/theme';
import SportSelector from '@/components/SportSelector';
import { useLiveSession } from '@/features/live/LiveSessionContext';

export default function SettingsScreen() {
  const { sport, setSport } = useLiveSession();
  const [maxHRInput, setMaxHRInput] = useState('190');

  const maxHRValue = parseInt(maxHRInput, 10);
  const maxHRValid = !isNaN(maxHRValue) && maxHRValue >= 100 && maxHRValue <= 220;

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.container}>
      {/* Max HR */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Heart Rate</Text>
        <View style={styles.row}>
          <Text style={styles.label}>Max HR</Text>
          <View style={styles.inputWrap}>
            <TextInput
              style={[styles.input, !maxHRValid && styles.inputError]}
              value={maxHRInput}
              onChangeText={setMaxHRInput}
              keyboardType="numeric"
              maxLength={3}
              accessibilityLabel="Maximum heart rate"
              placeholderTextColor={Colors.textSecondary}
            />
            <Text style={styles.inputUnit}>bpm</Text>
          </View>
        </View>
        {!maxHRValid && (
          <Text style={styles.errorText}>Enter a value between 100 and 220.</Text>
        )}
        <Text style={styles.hint}>
          195 is a demo value only. Use your actual measured max HR. This is an experimental prototype; do not use for medical monitoring.
        </Text>
      </View>

      {/* Default sport */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Default Sport</Text>
        <SportSelector value={sport} onChange={setSport} />
        <Text style={styles.hint}>Sport can also be changed before each session in Live.</Text>
      </View>

      {/* Devices */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Devices</Text>
        <View style={styles.devicePlaceholder}>
          <Text style={styles.devicePlaceholderTitle}>No devices connected</Text>
          <Text style={styles.hint}>
            Bluetooth sensor pairing will be available in Milestone 03.{'\n'}
            Currently running in simulated mode.
          </Text>
        </View>
      </View>

      {/* App info */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>About</Text>
        <Text style={styles.hint}>
          Pulse Performance v0.1 (Milestone 02){'\n'}
          Simulated data only — no real BLE sensor connected.{'\n'}
          Not a medical device. For research use only.
        </Text>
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
  devicePlaceholder: {
    gap: 6,
    paddingVertical: 8,
  },
  devicePlaceholderTitle: {
    color: Colors.textSecondary,
    fontSize: FontSize.md,
  },
});
