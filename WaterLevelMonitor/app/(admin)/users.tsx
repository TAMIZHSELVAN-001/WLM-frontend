import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { createUser, deleteUser, getAllUsers, updateUser } from '../../src/services/adminAPI';
import type { ListRenderItem } from 'react-native';
import type { AdminUser, AdminUserForm, NewAdminUserForm } from '../../src/types/admin';

type UserModalMode = 'create' | 'edit';

const EMPTY_USER_FORM: NewAdminUserForm = {
  name: '',
  e_mail: '',
  mobile_no: '',
  password: '',
  is_active: true,
  is_admin: false,
};

const getErrorMessage = (error: unknown, fallback: string) => {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const response = error as { response?: { data?: { message?: string; error?: string } } };
    const message = response.response?.data?.message ?? response.response?.data?.error;
    if (typeof message === 'string' && message.trim()) {
      return message;
    }
  }

  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }

  return fallback;
};

const looksLikeEmail = (value: string) => /\S+@\S+\.\S+/.test(value);

export default function UserManagement() {
  const router = useRouter();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [modalMode, setModalMode] = useState<UserModalMode>('create');
  const [form, setForm] = useState<NewAdminUserForm>(EMPTY_USER_FORM);

  const loadUsers = useCallback(async () => {
    try {
      const response = await getAllUsers(1, search.trim());
      setUsers(Array.isArray(response?.data) ? response.data : []);
    } catch (error) {
      Alert.alert('Error', getErrorMessage(error, 'Failed to load users'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const closeModal = () => {
    setModalVisible(false);
    setSelectedUser(null);
    setForm(EMPTY_USER_FORM);
    setModalMode('create');
  };

  const openCreateUser = () => {
    setModalMode('create');
    setSelectedUser(null);
    setForm(EMPTY_USER_FORM);
    setModalVisible(true);
  };

  const openEditUser = (user: AdminUser) => {
    setModalMode('edit');
    setSelectedUser(user);
    setForm({
      name: user.name ?? '',
      e_mail: user.e_mail ?? '',
      mobile_no: user.mobile_no ?? '',
      password: '',
      is_active: Boolean(user.is_active),
      is_admin: Boolean(user.is_admin),
    });
    setModalVisible(true);
  };

  const validateForm = () => {
    const trimmedName = form.name.trim();
    const trimmedEmail = form.e_mail.trim().toLowerCase();

    if (!trimmedName) {
      Alert.alert('Validation', 'Name is required');
      return false;
    }

    if (!trimmedEmail || !looksLikeEmail(trimmedEmail)) {
      Alert.alert('Validation', 'Enter a valid email address');
      return false;
    }

    if (modalMode === 'create' && !form.password.trim()) {
      Alert.alert('Validation', 'Password is required for new users');
      return false;
    }

    return true;
  };

  const handleSaveUser = async () => {
    if (!validateForm()) return;

    const payloadBase: AdminUserForm = {
      name: form.name.trim(),
      e_mail: form.e_mail.trim().toLowerCase(),
      mobile_no: form.mobile_no.trim(),
      is_active: form.is_active,
      is_admin: form.is_admin,
    };

    setSaving(true);

    try {
      if (modalMode === 'create') {
        await createUser({
          ...payloadBase,
          password: form.password,
        });
        Alert.alert('Success', 'User created successfully');
      } else if (selectedUser) {
        await updateUser(selectedUser.user_id, payloadBase);
        Alert.alert('Success', 'User updated successfully');
      }

      closeModal();
      setRefreshing(true);
      await loadUsers();
    } catch (error) {
      Alert.alert(
        'Error',
        getErrorMessage(error, modalMode === 'create' ? 'Failed to create user' : 'Failed to update user')
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUser = (user: AdminUser) => {
    Alert.alert(
      'Delete User',
      `Delete ${user.name}? This action cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteUser(user.user_id);
              Alert.alert('Success', 'User deleted successfully');
              setRefreshing(true);
              await loadUsers();
            } catch (error) {
              Alert.alert('Error', getErrorMessage(error, 'Failed to delete user'));
            }
          },
        },
      ]
    );
  };

  const renderUser: ListRenderItem<AdminUser> = ({ item }) => (
    <View style={styles.userCard}>
      <View style={styles.userHeader}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{(item.name?.charAt(0) ?? '?').toUpperCase()}</Text>
        </View>

        <View style={styles.userInfo}>
          <View style={styles.userTitleRow}>
            <Text style={styles.userName}>{item.name}</Text>
            <View style={[styles.roleBadge, item.is_admin ? styles.adminBadge : styles.userBadge]}>
              <Text style={styles.roleBadgeText}>{item.is_admin ? 'Admin' : 'User'}</Text>
            </View>
          </View>
          <Text style={styles.userEmail}>{item.e_mail}</Text>
          <Text style={styles.userMeta}>
            {item.mobile_no || 'No phone'} - {item.tank_count ?? 0} tanks
          </Text>
        </View>

        <View style={[styles.statusBadge, item.is_active ? styles.statusActive : styles.statusInactive]}>
          <Text style={styles.statusText}>{item.is_active ? 'Active' : 'Inactive'}</Text>
        </View>
      </View>

      <View style={styles.actionsRow}>
        <TouchableOpacity style={[styles.actionButton, styles.editButton]} onPress={() => openEditUser(item)}>
          <Text style={styles.actionText}>Edit</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.actionButton, styles.deleteButton]} onPress={() => handleDeleteUser(item)}>
          <Text style={[styles.actionText, styles.deleteText]}>Delete</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#0d47a1" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backButton}>Back</Text>
        </TouchableOpacity>

        <View style={styles.headerRow}>
          <View style={styles.headerCopy}>
            <Text style={styles.title}>User Management</Text>
            <Text style={styles.subtitle}>Create, edit, delete, and promote users</Text>
          </View>

          <TouchableOpacity style={styles.primaryButton} onPress={openCreateUser}>
            <Text style={styles.primaryButtonText}>+ Add User</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.searchWrap}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search by name or email"
          placeholderTextColor="#7c8796"
          value={search}
          onChangeText={setSearch}
        />
      </View>

      <FlatList
        data={users}
        renderItem={renderUser}
        keyExtractor={(item) => item.user_id.toString()}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadUsers} />}
        ListEmptyComponent={<Text style={styles.emptyText}>No users found</Text>}
      />

      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={closeModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.modalTitle}>
                {modalMode === 'create' ? 'Create User' : 'Edit User'}
              </Text>
              <Text style={styles.modalSubtitle}>
                {modalMode === 'create'
                  ? 'Add a new account from the admin panel.'
                  : 'Update the selected user account.'}
              </Text>

              <TextInput
                style={styles.input}
                placeholder="Full name"
                value={form.name}
                onChangeText={(text) => setForm(current => ({ ...current, name: text }))}
              />

              <TextInput
                style={styles.input}
                placeholder="Email address"
                keyboardType="email-address"
                autoCapitalize="none"
                value={form.e_mail}
                onChangeText={(text) => setForm(current => ({ ...current, e_mail: text }))}
              />

              <TextInput
                style={styles.input}
                placeholder="Mobile number"
                keyboardType="phone-pad"
                value={form.mobile_no}
                onChangeText={(text) => setForm(current => ({ ...current, mobile_no: text }))}
              />

              {modalMode === 'create' ? (
                <TextInput
                  style={styles.input}
                  placeholder="Temporary password"
                  secureTextEntry
                  value={form.password}
                  onChangeText={(text) => setForm(current => ({ ...current, password: text }))}
                />
              ) : null}

              <View style={styles.toggleCard}>
                <View style={styles.toggleCopy}>
                  <Text style={styles.toggleTitle}>Account status</Text>
                  <Text style={styles.toggleText}>Choose whether this user can sign in.</Text>
                </View>
                <TouchableOpacity
                  style={[styles.toggleChip, form.is_active ? styles.toggleOn : styles.toggleOff]}
                  onPress={() => setForm(current => ({ ...current, is_active: !current.is_active }))}
                >
                  <Text style={styles.toggleChipText}>{form.is_active ? 'Active' : 'Inactive'}</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.toggleCard}>
                <View style={styles.toggleCopy}>
                  <Text style={styles.toggleTitle}>Admin role</Text>
                  <Text style={styles.toggleText}>Allow this account to open the admin panel.</Text>
                </View>
                <TouchableOpacity
                  style={[styles.toggleChip, form.is_admin ? styles.toggleAdmin : styles.toggleOff]}
                  onPress={() => setForm(current => ({ ...current, is_admin: !current.is_admin }))}
                >
                  <Text style={styles.toggleChipText}>{form.is_admin ? 'Admin' : 'Standard'}</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.modalActions}>
                <TouchableOpacity style={styles.secondaryButton} onPress={closeModal} disabled={saving}>
                  <Text style={styles.secondaryButtonText}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.saveButton} onPress={handleSaveUser} disabled={saving}>
                  {saving ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.saveButtonText}>
                      {modalMode === 'create' ? 'Create User' : 'Save Changes'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f4f7fb',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f4f7fb',
  },
  header: {
    backgroundColor: '#0d47a1',
    paddingHorizontal: 18,
    paddingTop: 48,
    paddingBottom: 18,
  },
  backButton: {
    color: '#d9e8ff',
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  headerCopy: {
    flex: 1,
  },
  title: {
    color: '#fff',
    fontSize: 24,
    fontWeight: '800',
  },
  subtitle: {
    color: '#c6dafc',
    fontSize: 13,
    marginTop: 4,
  },
  primaryButton: {
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  primaryButtonText: {
    color: '#0d47a1',
    fontWeight: '800',
  },
  searchWrap: {
    padding: 16,
    paddingBottom: 6,
  },
  searchInput: {
    backgroundColor: '#fff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#d9e3f0',
    color: '#11233f',
    fontSize: 15,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  listContent: {
    padding: 16,
    paddingTop: 8,
    paddingBottom: 28,
  },
  userCard: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#dde6f2',
  },
  userHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#d4e4ff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: {
    color: '#0d47a1',
    fontSize: 20,
    fontWeight: '800',
  },
  userInfo: {
    flex: 1,
  },
  userTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  userName: {
    color: '#14243f',
    fontSize: 17,
    fontWeight: '800',
    flexShrink: 1,
  },
  roleBadge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  adminBadge: {
    backgroundColor: '#ffe9b7',
  },
  userBadge: {
    backgroundColor: '#e8eef8',
  },
  roleBadgeText: {
    color: '#5f460f',
    fontSize: 11,
    fontWeight: '800',
  },
  userEmail: {
    color: '#334866',
    fontSize: 14,
    marginBottom: 4,
  },
  userMeta: {
    color: '#69778b',
    fontSize: 12,
  },
  statusBadge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginLeft: 10,
  },
  statusActive: {
    backgroundColor: '#d9f5e3',
  },
  statusInactive: {
    backgroundColor: '#fde2e0',
  },
  statusText: {
    color: '#184b2a',
    fontSize: 11,
    fontWeight: '800',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  actionButton: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  editButton: {
    backgroundColor: '#e6f0ff',
  },
  deleteButton: {
    backgroundColor: '#fff0ef',
  },
  actionText: {
    color: '#17458f',
    fontWeight: '800',
  },
  deleteText: {
    color: '#b33a35',
  },
  emptyText: {
    textAlign: 'center',
    marginTop: 48,
    color: '#6d7c91',
    fontSize: 15,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(7, 19, 38, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#fff',
    borderRadius: 22,
    padding: 20,
    maxHeight: '88%',
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#132744',
  },
  modalSubtitle: {
    color: '#68788d',
    marginTop: 4,
    marginBottom: 18,
  },
  input: {
    backgroundColor: '#f6f8fc',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#dce5f0',
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#132744',
    marginBottom: 12,
  },
  toggleCard: {
    backgroundColor: '#f7f9fc',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#dfe7f1',
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  toggleCopy: {
    flex: 1,
  },
  toggleTitle: {
    color: '#1a2e4d',
    fontSize: 15,
    fontWeight: '800',
  },
  toggleText: {
    color: '#69778b',
    fontSize: 12,
    marginTop: 3,
  },
  toggleChip: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  toggleOn: {
    backgroundColor: '#0d8f52',
  },
  toggleAdmin: {
    backgroundColor: '#c38b28',
  },
  toggleOff: {
    backgroundColor: '#8b97a8',
  },
  toggleChipText: {
    color: '#fff',
    fontWeight: '800',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  secondaryButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: '#eef2f8',
  },
  secondaryButtonText: {
    color: '#38506d',
    fontWeight: '800',
  },
  saveButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: '#0d47a1',
  },
  saveButtonText: {
    color: '#fff',
    fontWeight: '800',
  },
});
