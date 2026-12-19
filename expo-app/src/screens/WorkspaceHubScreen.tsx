import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { AdminScreen } from './AdminScreen';
import type { HubSection } from './DashboardScreen';
import { FoldersScreen } from './FoldersScreen';
import { NotificationsScreen } from './NotificationsScreen';
import { RemindersScreen } from './RemindersScreen';
import { SettingsScreen } from './SettingsScreen';
import { TagsScreen } from './TagsScreen';

export function WorkspaceHubScreen({
  section,
  onSelectSection,
}: {
  section: HubSection;
  onSelectSection: (s: HubSection) => void;
}) {
  const { user, colors } = useAuth();

  if (section === 'reminders') return <RemindersScreen onBack={() => onSelectSection('menu')} />;
  if (section === 'notifications') return <NotificationsScreen onBack={() => onSelectSection('menu')} />;
  if (section === 'folders') return <FoldersScreen onBack={() => onSelectSection('menu')} />;
  if (section === 'tags') return <TagsScreen onBack={() => onSelectSection('menu')} />;
  if (section === 'settings') return <SettingsScreen onBack={() => onSelectSection('menu')} />;
  if (section === 'admin') return <AdminScreen onBack={() => onSelectSection('menu')} />;

  const items: {
    key: HubSection;
    title: string;
    subtitle: string;
    icon: keyof typeof Ionicons.glyphMap;
  }[] = [
    {
      key: 'reminders',
      title: 'Reminders',
      subtitle: 'Schedule one-time or recurring alerts',
      icon: 'alarm-outline',
    },
    {
      key: 'notifications',
      title: 'Notifications',
      subtitle: 'AI processing, reminders & shared note alerts',
      icon: 'notifications-outline',
    },
    {
      key: 'folders',
      title: 'Folders',
      subtitle: 'Organize notes into color-coded workspaces',
      icon: 'folder-open-outline',
    },
    {
      key: 'tags',
      title: 'Tags',
      subtitle: 'Manage topic labels across notes',
      icon: 'pricetags-outline',
    },
    {
      key: 'settings',
      title: 'Profile & Settings',
      subtitle: 'Theme, language, TTS voice, password & sessions',
      icon: 'settings-outline',
    },
  ];

  if (user?.role === 'ADMIN') {
    items.push({
      key: 'admin',
      title: 'Admin Console',
      subtitle: 'User governance, moderation & audit logs',
      icon: 'shield-checkmark-outline',
    });
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.content}
    >
      <Text style={[styles.heading, { color: colors.text }]}>Workspace &amp; Account</Text>
      <Text style={[styles.subtitle, { color: colors.muted }]}>
        Access all folders, tags, reminders, notifications, and settings.
      </Text>

      {items.map((item) => (
        <Pressable
          key={item.key}
          style={[styles.menuCard, { backgroundColor: colors.card, borderColor: colors.border }]}
          onPress={() => onSelectSection(item.key)}
        >
          <View style={[styles.iconBox, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name={item.icon} size={22} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.menuTitle, { color: colors.text }]}>{item.title}</Text>
            <Text style={[styles.menuSub, { color: colors.muted }]}>{item.subtitle}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  heading: { fontSize: 22, fontWeight: '800' },
  subtitle: { fontSize: 13, marginBottom: 4 },
  menuCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
  },
  iconBox: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  menuTitle: { fontSize: 15, fontWeight: '700' },
  menuSub: { fontSize: 12, marginTop: 2 },
});
