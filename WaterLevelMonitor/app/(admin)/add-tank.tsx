// ════════════════════════════════════════════════════════════
// ➕ ADD TANK
// app/(admin)/add-tank.tsx
// ════════════════════════════════════════════════════════════

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator
} from 'react-native';
import { useRouter } from 'expo-router';
import { createTank, getAllUsers } from '../../src/services/adminAPI';
import type { AdminUser, CreateTankPayload, NewTankForm } from '../../src/types/admin';

const getErrorMessage = (error: unknown, fallback: string) => {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const response = error as { response?: { data?: { message?: string; error?: string } } };
    const message = response.response?.data?.message;
    const details = response.response?.data?.error;
    if (typeof message === 'string' && message.trim()) {
      return message;
    }
    if (typeof details === 'string' && details.trim()) {
      return details;
    }
  }

  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }

  return fallback;
};

const extractUserRows = (payload: unknown): AdminUser[] => {
  if (Array.isArray(payload)) {
    return payload as AdminUser[];
  }

  if (!payload || typeof payload !== 'object') {
    return [];
  }

  const source = payload as {
    data?: unknown;
    users?: unknown;
    items?: unknown;
  };

  if (Array.isArray(source.data)) {
    return source.data as AdminUser[];
  }

  if (Array.isArray(source.users)) {
    return source.users as AdminUser[];
  }

  if (Array.isArray(source.items)) {
    return source.items as AdminUser[];
  }

  return [];
};

export default function AddTank() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [searchUser, setSearchUser] = useState('');
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [showUserPicker, setShowUserPicker] = useState(false);

  const [form, setForm] = useState<NewTankForm>({
    tank_name: '',
    capacity_liters: '',
    height_cm: '',
    location: '',
    description: ''
  });

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    try {
      const response = await getAllUsers(1, '');
      setUsers(extractUserRows(response).filter((user) => user.is_active !== false));
    } catch (error) {
      Alert.alert('Error', getErrorMessage(error, 'Failed to load users'));
    } finally {
      setLoadingUsers(false);
    }
  };

  const handleAddTank = async () => {
    const activeUser = selectedUser;

    // Validation
    if (!activeUser) {
      Alert.alert('Error', 'Please select a user');
      return;
    }

    if (!form.tank_name.trim()) {
      Alert.alert('Error', 'Tank name is required');
      return;
    }

    if (!form.capacity_liters || parseFloat(form.capacity_liters) <= 0) {
      Alert.alert('Error', 'Valid capacity is required');
      return;
    }

    if (!form.height_cm || parseFloat(form.height_cm) <= 0) {
      Alert.alert('Error', 'Valid height is required');
      return;
    }

    setLoading(true);

    try {
      const tankData: CreateTankPayload = {
        user_id: activeUser.user_id,
        tank_name: form.tank_name.trim(),
        capacity_liters: parseFloat(form.capacity_liters),
        height_cm: parseFloat(form.height_cm),
        location: form.location.trim() || null,
        description: form.description.trim() || null
      };

      await createTank(tankData);

      Alert.alert(
        'Success',
        `Tank "${form.tank_name}" added for ${activeUser.name}`,
        [
          {
            text: 'Add Another',
            onPress: () => {
              setForm({
                tank_name: '',
                capacity_liters: '',
                height_cm: '',
                location: '',
                description: ''
              });
              setSelectedUser(null);
            }
          },
          {
            text: 'Done',
            onPress: () => router.back()
          }
        ]
      );
    } catch (error: unknown) {
      Alert.alert('Error', getErrorMessage(error, 'Failed to add tank'));
    } finally {
      setLoading(false);
    }
  };

  const filteredUsers = users.filter(user =>
    user.name.toLowerCase().includes(searchUser.toLowerCase()) ||
    user.e_mail.toLowerCase().includes(searchUser.toLowerCase())
  );

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backButton}>‹ Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Add New Tank</Text>
      </View>

      <ScrollView style={styles.content}>
        {/* User Selection */}
        <View style={styles.section}>
          <Text style={styles.label}>Select User *</Text>
          
          <TouchableOpacity
            style={styles.userSelector}
            onPress={() => setShowUserPicker(!showUserPicker)}
          >
            <Text style={selectedUser ? styles.selectedUserText : styles.placeholderText}>
              {selectedUser ? `${selectedUser.name} (${selectedUser.e_mail})` : 'Tap to select user'}
            </Text>
            <Text style={styles.selectorArrow}>▼</Text>
          </TouchableOpacity>

          {showUserPicker && (
            <View style={styles.userPicker}>
              <TextInput
                style={styles.searchInput}
                placeholder="Search users..."
                value={searchUser}
                onChangeText={setSearchUser}
              />

              {loadingUsers ? (
                <ActivityIndicator style={{ marginTop: 20 }} />
              ) : filteredUsers.length === 0 ? (
                <Text style={styles.emptyUsersText}>No active users available</Text>
              ) : (
                <ScrollView style={styles.userList}>
                  {filteredUsers.map(user => (
                    <TouchableOpacity
                      key={user.user_id}
                      style={styles.userItem}
                      onPress={() => {
                        setSelectedUser(user);
                        setShowUserPicker(false);
                        setSearchUser('');
                      }}
                    >
                      <View style={styles.userAvatar}>
                        <Text style={styles.avatarText}>
                          {user.name.charAt(0).toUpperCase()}
                        </Text>
                      </View>
                      <View style={styles.userItemInfo}>
                        <Text style={styles.userItemName}>{user.name}</Text>
                        <Text style={styles.userItemEmail}>{user.e_mail}</Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}
            </View>
          )}
        </View>

        {/* Tank Details */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Tank Details</Text>

          <Text style={styles.label}>Tank Name *</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g., Main Water Tank"
            value={form.tank_name}
            onChangeText={(text) => setForm({ ...form, tank_name: text })}
          />

          <Text style={styles.label}>Capacity (Liters) *</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g., 1000"
            value={form.capacity_liters}
            onChangeText={(text) => setForm({ ...form, capacity_liters: text })}
            keyboardType="numeric"
          />

          <Text style={styles.label}>Height (cm) *</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g., 200"
            value={form.height_cm}
            onChangeText={(text) => setForm({ ...form, height_cm: text })}
            keyboardType="numeric"
          />

          <Text style={styles.label}>Location (Optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g., Rooftop, Building A"
            value={form.location}
            onChangeText={(text) => setForm({ ...form, location: text })}
          />

          <Text style={styles.label}>Description (Optional)</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            placeholder="Additional notes about the tank..."
            value={form.description}
            onChangeText={(text) => setForm({ ...form, description: text })}
            multiline
            numberOfLines={4}
          />
        </View>

        {/* Add Button */}
        <TouchableOpacity
          style={[styles.addButton, loading && styles.addButtonDisabled]}
          onPress={handleAddTank}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.addButtonText}>➕ Add Tank</Text>
          )}
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    backgroundColor: '#0d47a1',
    padding: 16,
    paddingTop: 48,
  },
  backButton: {
    fontSize: 24,
    color: '#fff',
    marginBottom: 8,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
  },
  content: {
    flex: 1,
  },
  section: {
    backgroundColor: '#fff',
    padding: 16,
    marginTop: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
    marginBottom: 8,
    marginTop: 12,
  },
  input: {
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  userSelector: {
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  selectedUserText: {
    fontSize: 14,
    color: '#333',
    flex: 1,
  },
  placeholderText: {
    fontSize: 14,
    color: '#999',
    flex: 1,
  },
  selectorArrow: {
    fontSize: 12,
    color: '#666',
  },
  userPicker: {
    backgroundColor: '#fff',
    borderRadius: 8,
    marginTop: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    maxHeight: 300,
  },
  searchInput: {
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
    padding: 10,
    marginBottom: 8,
  },
  userList: {
    maxHeight: 200,
  },
  emptyUsersText: {
    color: '#666',
    fontSize: 14,
    paddingVertical: 18,
    textAlign: 'center',
  },
  userItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  userAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1976d2',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  avatarText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#fff',
  },
  userItemInfo: {
    flex: 1,
  },
  userItemName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },
  userItemEmail: {
    fontSize: 12,
    color: '#666',
  },
  addButton: {
    backgroundColor: '#0d47a1',
    margin: 16,
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  addButtonDisabled: {
    opacity: 0.6,
  },
  addButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#fff',
  },
});
