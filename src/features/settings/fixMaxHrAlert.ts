import { Alert } from 'react-native';
import { MAX_HR_MAX, MAX_HR_MIN } from '../../domain/settings';
import { strings } from '../../strings';

/** Explains why leaving Settings is blocked while the max HR field is invalid. */
export function showFixMaxHrAlert(savedMaxHr: number): void {
  Alert.alert(
    strings.settings.fixMaxHrTitle,
    strings.settings.fixMaxHrMessage(MAX_HR_MIN, MAX_HR_MAX, savedMaxHr),
    [{ text: strings.settings.ok }],
  );
}
