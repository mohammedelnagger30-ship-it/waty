import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import {
  BookOpen,
  ChartNoAxesCombined,
  ClipboardCheck,
  Cloud,
  Database,
  FolderKanban,
  Settings,
  Target,
  Timer,
} from 'lucide-react-native';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { useTheme } from '@/src/context';
import { useI18n, type TranslationKey } from '@/src/i18n';
import { iconSize, spacing, typography, radius } from '@/src/theme';

const MORE_SECTIONS: readonly {
  title: TranslationKey;
  links: readonly { href: Href; title: TranslationKey; icon: typeof Target }[];
}[] = [
  {
    title: 'more.section.productivity',
    links: [
      { href: '/projects', title: 'projects.tab', icon: FolderKanban },
      { href: '/plans', title: 'plans.title', icon: Target },
      { href: '/stats', title: 'stats.title', icon: ChartNoAxesCombined },
      { href: '/focus', title: 'pomodoro.title', icon: Timer },
      { href: '/templates', title: 'templates.title', icon: BookOpen },
      { href: '/review', title: 'review.title', icon: ClipboardCheck },
    ],
  },
  {
    title: 'more.section.account',
    links: [{ href: '/account', title: 'account.title', icon: Cloud }],
  },
  {
    title: 'more.section.data',
    links: [{ href: '/data', title: 'data.title', icon: Database }],
  },
  {
    title: 'more.section.settings',
    links: [{ href: '/settings', title: 'settings.title', icon: Settings }],
  },
];

export default function MoreScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const { t, isRTL } = useI18n();
  const { width } = useWindowDimensions();
  const twoColumn = width >= 600;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ScreenHeader title={t('tab.more')} />
      <ScrollView contentContainerStyle={styles.content}>
        {MORE_SECTIONS.map((section) => (
          <View key={section.title} style={styles.section}>
            <Text style={[styles.sectionTitle, { color: theme.text.tertiary, fontFamily: typography.fontFamilySemiBold }]}>
              {t(section.title)}
            </Text>
            <View style={styles.sectionLinks}>
              {section.links.map(({ href, title, icon: Icon }) => (
                <Pressable
                  key={href.toString()}
                  onPress={() => router.push(href)}
                  accessibilityRole="button"
                  accessibilityLabel={t(title)}
                  style={({ pressed }) => [
                    styles.link,
                    {
                      backgroundColor: pressed ? theme.primary[500] + '10' : theme.surface,
                      borderColor: theme.border,
                      width: twoColumn ? '47%' : '100%',
                    },
                  ]}
                >
                  <View style={[styles.icon, { backgroundColor: theme.primary[500] + '18' }]}>
                    <Icon size={iconSize.lg} color={theme.primary[500]} />
                  </View>
                  <Text style={[styles.title, { color: theme.text.primary, fontFamily: typography.fontFamilySemiBold }]}>
                    {t(title)}
                  </Text>
                  <Text style={[styles.arrow, { color: theme.text.tertiary }]}>
                    {isRTL ? '‹' : '›'}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  section: {
    gap: spacing.xs,
  },
  sectionTitle: {
    fontSize: typography.sizes.sm,
  },
  sectionLinks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  link: {
    minHeight: 64,
    borderWidth: 1,
    borderRadius: radius.interactive,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    fontSize: typography.sizes.md,
  },
  arrow: {
    fontSize: typography.sizes.xl,
  },
});
