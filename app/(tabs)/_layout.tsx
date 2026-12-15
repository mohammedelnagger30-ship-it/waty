import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Tabs } from 'expo-router';
import { StyleSheet, Text, View, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Calendar,
  CalendarDays,
  CheckSquare,
  MoreHorizontal,
} from 'lucide-react-native';
import { useTheme } from '@/src/context';
import { useI18n, type TranslationKey } from '@/src/i18n';
import { settingsRepository, subscribeToSettings } from '@/src/storage';
import type { Settings } from '@/src/storage/entities';
import { spacing, iconSize, iconStroke, typography, useResponsive } from '@/src/theme';

const TAB_DEFS = [
  { name: 'index', icon: Calendar, label: 'tab.today' },
  { name: 'tasks', icon: CheckSquare, label: 'tab.tasks' },
  { name: 'calendar', icon: CalendarDays, label: 'tab.calendar' },
  { name: 'more', icon: MoreHorizontal, label: 'tab.more' },
] as const satisfies readonly {
  name: string;
  icon: typeof Calendar;
  label: TranslationKey;
}[];

type TabIconProps = {
  Icon: typeof Calendar;
  focused: boolean;
  color: string;
  activeColor: string;
};

/** Stable component identity keeps icons mounted across layout re-renders. */
function TabIcon({ Icon, focused, color, activeColor }: TabIconProps) {
  const responsive = useResponsive();
  return (
    <View
      style={[
        styles.iconWrap,
        responsive.isWide && styles.iconWrapWide,
        focused && { backgroundColor: activeColor + '18' },
      ]}
    >
      <Icon
        color={color}
        size={iconSize.xl}
        strokeWidth={focused ? iconStroke.emphasis : iconStroke.regular}
      />
    </View>
  );
}

function normalizedTabOrder(settings?: Pick<Settings, 'tabOrder'> | null): string[] {
  const stored = (settings?.tabOrder ?? []).filter((name) =>
    TAB_DEFS.some((tab) => tab.name === name),
  );
  TAB_DEFS.forEach((tab) => {
    if (!stored.includes(tab.name)) stored.push(tab.name);
  });
  return stored;
}

export default function TabLayout() {
  const { theme } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const responsive = useResponsive();
  const activeColor = theme.primary[500];
  const [tabOrder, setTabOrder] = useState<string[]>(TAB_DEFS.map((tab) => tab.name));

  // Settings change often (theme, language, notifications). Only update when
  // the order actually differs so screen options are not rebuilt every time.
  const applyTabOrder = useCallback((settings?: Pick<Settings, 'tabOrder'> | null) => {
    const next = normalizedTabOrder(settings);
    setTabOrder((current) =>
      current.length === next.length && current.every((name, index) => name === next[index])
        ? current
        : next,
    );
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToSettings(applyTabOrder);
    void settingsRepository.getOrCreate().then(applyTabOrder);
    return unsubscribe;
  }, [applyTabOrder]);

  // Stable icon renderers: a new anonymous component type would remount tab icons.
  const tabIcons = useMemo(() => {
    const icons = {} as Record<
      string,
      (props: { focused: boolean; color: string; size: number }) => ReactNode
    >;
    TAB_DEFS.forEach((tab) => {
      icons[tab.name] = ({ focused, color }) => (
        <TabIcon Icon={tab.icon} focused={focused} color={color} activeColor={activeColor} />
      );
    });
    return icons;
  }, [activeColor]);

  const orderedTabs = useMemo(
    () => [...TAB_DEFS].sort((a, b) => tabOrder.indexOf(a.name) - tabOrder.indexOf(b.name)),
    [tabOrder],
  );

  const screenOptions = useMemo(
    () => ({
      headerShown: false,
      tabBarActiveTintColor: theme.tab.active,
      tabBarInactiveTintColor: theme.tab.inactive,
      tabBarAllowFontScaling: true,
      tabBarShowLabel: true,
      tabBarStyle: {
        backgroundColor: theme.tab.background,
        borderTopColor: 'transparent',
        borderTopWidth: 0,
        height:
          (Platform.OS === 'ios' ? 76 : 72) +
          (responsive.isWide ? 8 : 0) +
          Math.max(insets.bottom, 0),
        paddingBottom: Math.max(insets.bottom, Platform.OS === 'ios' ? 8 : 4),
        paddingTop: 6,
        paddingHorizontal: spacing.sm,
        shadowColor: theme.shadow.colorStrong,
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: theme.isDark ? 0.18 : 0.05,
        shadowRadius: 12,
        elevation: 12,
      },
      tabBarLabelStyle: {
        fontFamily: typography.fontFamily,
        fontSize: typography.sizes.xs,
        marginTop: 0,
      },
      tabBarIconStyle: {
        marginBottom: -2,
      },
    }),
    [theme, insets.bottom, responsive.isWide],
  );

  return (
    <View style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <Tabs screenOptions={screenOptions}>
        {orderedTabs.map((tab) => (
          <Tabs.Screen
            key={tab.name}
            name={tab.name}
            options={{
              title: t(tab.label),
              tabBarIcon: tabIcons[tab.name],
              tabBarLabel: ({ color }) => (
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  allowFontScaling
                  style={{ color, fontFamily: typography.fontFamily, fontSize: typography.sizes.xs }}
                >
                  {t(tab.label)}
                </Text>
              ),
            }}
          />
        ))}
        <Tabs.Screen
          name="notifications"
          options={{
            href: null,
          }}
        />
        <Tabs.Screen name="projects" options={{ href: null }} />
        <Tabs.Screen name="plans" options={{ href: null }} />
        <Tabs.Screen name="stats" options={{ href: null }} />
        <Tabs.Screen name="settings" options={{ href: null }} />
      </Tabs>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  iconWrap: {
    width: 48,
    height: 30,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapWide: {
    width: 60,
    height: 36,
    borderRadius: 18,
  },
});
