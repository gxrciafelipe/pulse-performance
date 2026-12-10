import { StyleSheet, Text, View } from 'react-native';
import { Colors, FontSize } from '@/components/theme';

export default function SettingsScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.placeholder}>Settings — coming in Milestone 02</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholder: {
    color: Colors.textSecondary,
    fontSize: FontSize.md,
  },
});
