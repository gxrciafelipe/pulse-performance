import { Colors, FontSize, Radius } from '../theme';

describe('theme', () => {
  it('exports background colour', () => {
    expect(Colors.background).toBe('#090E16');
  });

  it('exports card colour', () => {
    expect(Colors.card).toBe('#111925');
  });

  it('exports accent (mint) colour', () => {
    expect(Colors.accent).toBe('#42E8B4');
  });

  it('exports HR coral colour', () => {
    expect(Colors.hrCoral).toBe('#FF5468');
  });

  it('exports secondary text colour', () => {
    expect(Colors.textSecondary).toBe('#94A3B8');
  });

  it('exports primary text colour', () => {
    expect(Colors.textPrimary).toBe('#FFFFFF');
  });

  it('exports border colour', () => {
    expect(Colors.border).toBe('#1E2D3D');
  });

  it('exports font sizes', () => {
    expect(FontSize.md).toBeGreaterThan(0);
  });

  it('exports border radius', () => {
    expect(Radius.md).toBeGreaterThan(0);
  });
});
