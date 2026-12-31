import { StyleSheet } from 'react-native';

import { GlassCard } from '@/shared/ui/GlassCard';
import { TextLines } from '@/shared/ui/TextLines';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic, space } from '@/shared/ui/tokens';

interface LegalSection {
  id: string;
  title: string;
  paragraphs: readonly string[];
}

export const LegalSections = ({ sections }: { sections: readonly LegalSection[] }) => {
  const { theme } = useTheme();

  return (
    <>
      {sections.map((section) => (
        <GlassCard key={section.id} title={section.title}>
          <TextLines
            lines={section.paragraphs}
            style={[styles.paragraph, { color: theme.textSecondary }]}
          />
        </GlassCard>
      ))}
    </>
  );
};

const styles = StyleSheet.create({
  paragraph: {
    fontSize: semantic.form.labelSize,
    lineHeight: space['5'],
  },
});
