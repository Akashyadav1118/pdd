import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import {
  DashboardScreen,
  type HubSection,
  type MainTab,
} from './src/screens/DashboardScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { NoteDetailScreen } from './src/screens/NoteDetailScreen';
import { NotesScreen } from './src/screens/NotesScreen';
import { RecorderScreen } from './src/screens/RecorderScreen';
import { SearchScreen } from './src/screens/SearchScreen';
import { WorkspaceHubScreen } from './src/screens/WorkspaceHubScreen';

const TABS: { key: MainTab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'home', label: 'Home', icon: 'home-outline' },
  { key: 'notes', label: 'Notes', icon: 'document-text-outline' },
  { key: 'record', label: 'Record', icon: 'mic-outline' },
  { key: 'search', label: 'Search', icon: 'search-outline' },
  { key: 'hub', label: 'More', icon: 'grid-outline' },
];

function MainNavigator() {
  const { user, isLoading, colors, theme } = useAuth();
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [hubSection, setHubSection] = useState<HubSection>('menu');
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);

  const navigateTab = (tab: MainTab, nextHubSection?: HubSection) => {
    setActiveTab(tab);
    if (tab === 'hub') {
      setHubSection(nextHubSection || 'menu');
    }
  };

  if (isLoading) {
    return (
      <SafeAreaView style={[styles.centered, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.bg }]}>
        <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
        <LoginScreen />
      </SafeAreaView>
    );
  }

  if (selectedNoteId) {
    return (
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.bg }]}>
        <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
        <NoteDetailScreen
          noteId={selectedNoteId}
          onBack={() => setSelectedNoteId(null)}
          onOpenNote={(nextId) => setSelectedNoteId(nextId)}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bg }]} edges={['top', 'left', 'right']}>
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
      <View style={styles.body}>
        {activeTab === 'home' && (
          <DashboardScreen
            onOpenNote={setSelectedNoteId}
            onNavigateTab={navigateTab}
          />
        )}
        {activeTab === 'notes' && <NotesScreen onOpenNote={setSelectedNoteId} />}
        {activeTab === 'record' && <RecorderScreen onOpenNote={setSelectedNoteId} />}
        {activeTab === 'search' && <SearchScreen onOpenNote={setSelectedNoteId} />}
        {activeTab === 'hub' && (
          <WorkspaceHubScreen section={hubSection} onSelectSection={setHubSection} />
        )}
      </View>

      <SafeAreaView
        edges={['bottom']}
        style={[styles.tabBarWrap, { backgroundColor: colors.card, borderTopColor: colors.border }]}
      >
        <View style={styles.tabBar}>
          {TABS.map((item) => {
            const active = activeTab === item.key;
            return (
              <Pressable
                key={item.key}
                style={styles.tabItem}
                onPress={() => navigateTab(item.key, item.key === 'hub' ? 'menu' : undefined)}
              >
                <Ionicons
                  name={item.icon}
                  size={21}
                  color={active ? colors.primary : colors.muted}
                />
                <Text
                  style={[
                    styles.tabLabel,
                    { color: active ? colors.primary : colors.muted },
                    active && styles.tabLabelActive,
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </SafeAreaView>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <MainNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1 },
  tabBarWrap: { borderTopWidth: 1 },
  tabBar: { flexDirection: 'row', paddingVertical: 8 },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  tabLabel: { fontSize: 11, fontWeight: '600' },
  tabLabelActive: { fontWeight: '700' },
});
