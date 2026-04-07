import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  RefreshControl,
  Modal,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import type { ListRenderItem } from 'react-native';

import { getAllTanks, updateTank } from '../../src/services/adminAPI';
import type { AdminTank, AdminTankForm, UpdateTankPayload } from '../../src/types/admin';

const EMPTY_EDIT_FORM: AdminTankForm = {
  tank_name: '',
  capacity_liters: '',
  height_cm: '',
  location: '',
  description: '',
  is_active: true,
};

type TankStatusFilter = 'active' | 'inactive' | 'deleted' | 'all';

const FILTER_OPTIONS: { label: string; value: TankStatusFilter }[] = [
  { label: 'Active', value: 'active' },
  { label: 'Inactive', value: 'inactive' },
  { label: 'Deleted', value: 'deleted' },
  { label: 'All', value: 'all' },
];

const buildTankUpdatePayload = (
  tank: AdminTank,
  isActive: boolean = tank.is_active
): UpdateTankPayload => ({
  tank_name: tank.tank_name,
  capacity_liters: tank.capacity_liters,
  height_cm: tank.height_cm,
  location: tank.location ?? null,
  description: tank.description ?? null,
  is_active: isActive,
});

const getLevelColor = (level: number | null) => {
  if (level == null || Number.isNaN(level)) return '#94a3b8';
  if (level < 20) return '#ef4444';
  if (level > 80) return '#f59e0b';
  return '#22c55e';
};

const getTankStatus = (tank: AdminTank): TankStatusFilter => {
  if (tank.deleted_at) return 'deleted';
  if (!tank.is_active) return 'inactive';
  return 'active';
};

const getTankStatusLabel = (tank: AdminTank) => {
  const status = getTankStatus(tank);

  if (status === 'deleted') return 'Deleted';
  if (status === 'inactive') return 'Inactive';
  return 'Active';
};

const getErrorMessage = (error: unknown, fallback: string) => {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const response = error as { response?: { data?: { message?: string; error?: string } } };
    const message = response.response?.data?.message;
    const details = response.response?.data?.error;

    if (typeof details === 'string' && details.trim()) {
      return details;
    }

    if (typeof message === 'string' && message.trim()) {
      return message;
    }
  }

  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }

  return fallback;
};

const extractTankRows = (payload: unknown): AdminTank[] => {
  if (Array.isArray(payload)) {
    return payload as AdminTank[];
  }

  if (!payload || typeof payload !== 'object') {
    return [];
  }

  const source = payload as {
    data?: unknown;
    tanks?: unknown;
    items?: unknown;
  };

  if (Array.isArray(source.data)) {
    return source.data as AdminTank[];
  }

  if (Array.isArray(source.tanks)) {
    return source.tanks as AdminTank[];
  }

  if (Array.isArray(source.items)) {
    return source.items as AdminTank[];
  }

  return [];
};

export default function TankManagement() {
  const router = useRouter();
  const [tanks, setTanks] = useState<AdminTank[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [selectedTank, setSelectedTank] = useState<AdminTank | null>(null);
  const [editForm, setEditForm] = useState<AdminTankForm>(EMPTY_EDIT_FORM);
  const [statusFilter, setStatusFilter] = useState<TankStatusFilter>('all');
  const [statusUpdatingTankId, setStatusUpdatingTankId] = useState<AdminTank['tank_id'] | null>(null);

  const loadTanks = useCallback(async () => {
    try {
      const response = await getAllTanks(null, 1, statusFilter);
      setTanks(extractTankRows(response));
    } catch (error) {
      Alert.alert('Error', getErrorMessage(error, 'Failed to load tanks'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadTanks();
  }, [loadTanks]);

  const closeEditModal = () => {
    setEditModalVisible(false);
    setSelectedTank(null);
    setEditForm(EMPTY_EDIT_FORM);
  };

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    void loadTanks();
  }, [loadTanks]);

  const handleEditTank = (tank: AdminTank) => {
    setSelectedTank(tank);
    setEditForm({
      tank_name: tank.tank_name,
      capacity_liters: tank.capacity_liters.toString(),
      height_cm: tank.height_cm.toString(),
      location: tank.location || '',
      description: tank.description || '',
      is_active: tank.is_active,
    });
    setEditModalVisible(true);
  };

  const handleSaveTank = async () => {
    const activeTank = selectedTank;

    if (!activeTank) {
      Alert.alert('Error', 'Please select a tank to edit');
      return;
    }

    const tankName = editForm.tank_name.trim();
    const capacity = parseFloat(editForm.capacity_liters);
    const height = parseFloat(editForm.height_cm);

    if (!tankName) {
      Alert.alert('Error', 'Tank name is required');
      return;
    }

    if (Number.isNaN(capacity) || capacity <= 0) {
      Alert.alert('Error', 'Enter a valid capacity');
      return;
    }

    if (Number.isNaN(height) || height <= 0) {
      Alert.alert('Error', 'Enter a valid height');
      return;
    }

    try {
      const updates: UpdateTankPayload = {
        ...buildTankUpdatePayload(activeTank, editForm.is_active),
        tank_name: tankName,
        capacity_liters: capacity,
        height_cm: height,
        location: editForm.location.trim() || null,
        description: editForm.description.trim() || null,
      };

      await updateTank(activeTank.tank_id, updates);
      Alert.alert('Success', 'Tank updated successfully');
      closeEditModal();
      void loadTanks();
    } catch (error) {
      Alert.alert('Error', getErrorMessage(error, 'Failed to update tank'));
    }
  };

  const handleToggleTankStatus = (tank: AdminTank) => {
    const tankStatus = getTankStatus(tank);
    const nextIsActive = tankStatus !== 'active';
    const actionLabel = nextIsActive ? 'Activate' : 'Deactivate';

    Alert.alert(
      `${actionLabel} Tank`,
      `Do you want to ${actionLabel.toLowerCase()} "${tank.tank_name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: actionLabel,
          onPress: async () => {
            try {
              setStatusUpdatingTankId(tank.tank_id);
              await updateTank(tank.tank_id, buildTankUpdatePayload(tank, nextIsActive));
              Alert.alert(
                'Success',
                `Tank ${nextIsActive ? 'activated' : 'deactivated'} successfully`
              );
              void loadTanks();
            } catch (error) {
              Alert.alert(
                'Error',
                getErrorMessage(error, `Failed to ${actionLabel.toLowerCase()} tank`)
              );
            } finally {
              setStatusUpdatingTankId(null);
            }
          },
        },
      ]
    );
  };

  const handleFilterChange = (nextFilter: TankStatusFilter) => {
    if (nextFilter === statusFilter) {
      return;
    }

    setLoading(true);
    setStatusFilter(nextFilter);
  };

  const renderTank: ListRenderItem<AdminTank> = ({ item }) => {
    const parsedLevel =
      typeof item.current_level === 'string'
        ? parseFloat(item.current_level)
        : item.current_level;
    const safeLevel =
      typeof parsedLevel === 'number' && !Number.isNaN(parsedLevel) ? parsedLevel : null;
    const isStatusUpdating = statusUpdatingTankId === item.tank_id;
    const tankStatus = getTankStatus(item);
    const statusBadgeStyle =
      tankStatus === 'active'
        ? styles.statusBadgeActive
        : tankStatus === 'deleted'
          ? styles.statusBadgeDeleted
          : styles.statusBadgeInactive;
    const statusActionTextStyle =
      tankStatus === 'active' ? styles.deactivateText : styles.reactivateText;

    return (
      <View style={styles.tankCard}>
        <View style={styles.tankHeader}>
          <View style={styles.tankIcon}>
            <Text style={styles.tankIconText}>TK</Text>
          </View>

          <View style={styles.tankInfo}>
            <Text style={styles.tankName}>{item.tank_name}</Text>
            <Text style={styles.tankUser}>User: {item.user_name}</Text>
            <Text style={styles.tankMeta}>Email: {item.e_mail}</Text>
          </View>

          <View
            style={[
              styles.statusBadge,
              statusBadgeStyle,
            ]}
          >
            <Text style={styles.statusText}>{getTankStatusLabel(item)}</Text>
          </View>
        </View>

        <View style={styles.tankDetails}>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Capacity</Text>
            <Text style={styles.detailValue}>{item.capacity_liters} L</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Height</Text>
            <Text style={styles.detailValue}>{item.height_cm} cm</Text>
          </View>

          {item.location ? (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Location</Text>
              <Text style={styles.detailValue}>{item.location}</Text>
            </View>
          ) : null}
        </View>

        {safeLevel !== null ? (
          <View style={styles.levelContainer}>
            <Text style={styles.levelLabel}>Current level</Text>
            <View style={styles.levelBar}>
              <View
                style={[
                  styles.levelFill,
                  {
                    width: `${Math.max(0, Math.min(safeLevel, 100))}%`,
                    backgroundColor: getLevelColor(safeLevel),
                  },
                ]}
              />
            </View>
            <Text style={[styles.levelText, { color: getLevelColor(safeLevel) }]}>
              {safeLevel.toFixed(1)}%
            </Text>
          </View>
        ) : null}

        <View style={styles.tankActions}>
          <TouchableOpacity
            style={[styles.actionBtn, styles.editBtn]}
            onPress={() => handleEditTank(item)}
          >
            <Text style={styles.actionBtnText}>Edit</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.actionBtn,
              tankStatus === 'active' ? styles.deactivateBtn : styles.activateBtn,
              isStatusUpdating && styles.actionBtnDisabled,
            ]}
            onPress={() => handleToggleTankStatus(item)}
            disabled={isStatusUpdating}
          >
            <Text style={[styles.actionBtnText, statusActionTextStyle]}>
              {isStatusUpdating
                ? tankStatus === 'active'
                  ? 'Deactivating...'
                  : 'Activating...'
                : tankStatus === 'active'
                  ? 'Deactivate'
                  : 'Activate'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const emptyText =
    statusFilter === 'inactive'
      ? 'No inactive tanks found'
      : statusFilter === 'deleted'
        ? 'No deleted tanks found'
      : statusFilter === 'all'
        ? 'No tanks found'
        : 'No active tanks found';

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

        <Text style={styles.title}>Tank Management</Text>

        <TouchableOpacity style={styles.addButton} onPress={() => router.push('/(admin)/add-tank')}>
          <Text style={styles.addButtonText}>Add</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.filterBar}>
        {FILTER_OPTIONS.map((option) => {
          const isSelected = option.value === statusFilter;

          return (
            <TouchableOpacity
              key={option.value}
              style={[styles.filterChip, isSelected && styles.filterChipActive]}
              onPress={() => handleFilterChange(option.value)}
            >
              <Text style={[styles.filterChipText, isSelected && styles.filterChipTextActive]}>
                {option.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.filterHint}>Use the Inactive or Deleted tabs to activate tanks when needed.</Text>

      <FlatList
        data={tanks}
        renderItem={renderTank}
        keyExtractor={(item) => item.tank_id.toString()}
        contentContainerStyle={styles.listContainer}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
        ListEmptyComponent={<Text style={styles.emptyText}>{emptyText}</Text>}
      />

      <Modal
        visible={editModalVisible}
        animationType="slide"
        transparent
        onRequestClose={closeEditModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Edit Tank</Text>

            <TextInput
              style={styles.input}
              placeholder="Tank Name"
              value={editForm.tank_name}
              onChangeText={(text) => setEditForm((current) => ({ ...current, tank_name: text }))}
            />

            <TextInput
              style={styles.input}
              placeholder="Capacity (Liters)"
              value={editForm.capacity_liters}
              onChangeText={(text) =>
                setEditForm((current) => ({ ...current, capacity_liters: text }))
              }
              keyboardType="numeric"
            />

            <TextInput
              style={styles.input}
              placeholder="Height (cm)"
              value={editForm.height_cm}
              onChangeText={(text) => setEditForm((current) => ({ ...current, height_cm: text }))}
              keyboardType="numeric"
            />

            <TextInput
              style={styles.input}
              placeholder="Location (Optional)"
              value={editForm.location}
              onChangeText={(text) => setEditForm((current) => ({ ...current, location: text }))}
            />

            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Description (Optional)"
              value={editForm.description}
              onChangeText={(text) =>
                setEditForm((current) => ({ ...current, description: text }))
              }
              multiline
              numberOfLines={3}
            />

            <View style={styles.switchContainer}>
              <Text style={styles.switchLabel}>Tank Status</Text>
              <TouchableOpacity
                style={[styles.switch, editForm.is_active && styles.switchActive]}
                onPress={() =>
                  setEditForm((current) => ({ ...current, is_active: !current.is_active }))
                }
              >
                <Text style={styles.switchText}>
                  {editForm.is_active ? 'Active' : selectedTank?.deleted_at ? 'Deleted' : 'Inactive'}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.cancelBtn]}
                onPress={closeEditModal}
              >
                <Text style={styles.modalBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity style={[styles.modalBtn, styles.saveBtn]} onPress={handleSaveTank}>
                <Text style={[styles.modalBtnText, styles.saveBtnText]}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    backgroundColor: '#0d47a1',
    paddingHorizontal: 16,
    paddingBottom: 16,
    paddingTop: 48,
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  backButton: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  title: {
    flex: 1,
    color: '#ffffff',
    fontSize: 24,
    fontWeight: '700',
    textAlign: 'center',
  },
  addButton: {
    backgroundColor: '#ffffff',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  addButtonText: {
    color: '#0d47a1',
    fontSize: 14,
    fontWeight: '700',
  },
  filterBar: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  filterChip: {
    backgroundColor: '#e2e8f0',
    borderRadius: 999,
    marginRight: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  filterChipActive: {
    backgroundColor: '#0d47a1',
  },
  filterChipText: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '600',
  },
  filterChipTextActive: {
    color: '#ffffff',
  },
  filterHint: {
    color: '#64748b',
    fontSize: 12,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  listContainer: {
    flexGrow: 1,
    padding: 16,
  },
  tankCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    marginBottom: 14,
    padding: 16,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  tankHeader: {
    flexDirection: 'row',
    marginBottom: 14,
  },
  tankIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#dbeafe',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  tankIconText: {
    color: '#0d47a1',
    fontSize: 15,
    fontWeight: '700',
  },
  tankInfo: {
    flex: 1,
    paddingRight: 12,
  },
  tankName: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  tankUser: {
    color: '#475569',
    fontSize: 13,
    marginBottom: 2,
  },
  tankMeta: {
    color: '#64748b',
    fontSize: 12,
  },
  statusBadge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statusBadgeActive: {
    backgroundColor: '#dcfce7',
  },
  statusBadgeInactive: {
    backgroundColor: '#fef3c7',
  },
  statusBadgeDeleted: {
    backgroundColor: '#fee2e2',
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a',
  },
  tankDetails: {
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  detailLabel: {
    color: '#64748b',
    fontSize: 13,
  },
  detailValue: {
    color: '#0f172a',
    fontSize: 13,
    fontWeight: '600',
  },
  levelContainer: {
    marginBottom: 14,
  },
  levelLabel: {
    color: '#64748b',
    fontSize: 12,
    marginBottom: 6,
  },
  levelBar: {
    height: 8,
    backgroundColor: '#e2e8f0',
    borderRadius: 999,
    overflow: 'hidden',
    marginBottom: 6,
  },
  levelFill: {
    height: '100%',
  },
  levelText: {
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'right',
  },
  tankActions: {
    flexDirection: 'row',
  },
  actionBtn: {
    flex: 1,
    alignItems: 'center',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 11,
  },
  actionBtnSpacing: {
    marginRight: 8,
  },
  actionBtnDisabled: {
    opacity: 0.6,
  },
  editBtn: {
    backgroundColor: '#dbeafe',
  },
  activateBtn: {
    backgroundColor: '#dcfce7',
  },
  deactivateBtn: {
    backgroundColor: '#fef3c7',
  },
  actionBtnText: {
    color: '#0f172a',
    fontSize: 13,
    fontWeight: '700',
  },
  reactivateText: {
    color: '#14532d',
  },
  deactivateText: {
    color: '#92400e',
  },
  emptyText: {
    color: '#94a3b8',
    fontSize: 16,
    marginTop: 36,
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modalContent: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
  },
  modalTitle: {
    color: '#0f172a',
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 16,
  },
  input: {
    backgroundColor: '#f8fafc',
    borderColor: '#e2e8f0',
    borderRadius: 10,
    borderWidth: 1,
    color: '#0f172a',
    fontSize: 15,
    marginBottom: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  textArea: {
    height: 90,
    textAlignVertical: 'top',
  },
  switchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  switchLabel: {
    color: '#334155',
    fontSize: 14,
    fontWeight: '600',
  },
  switch: {
    backgroundColor: '#ef4444',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  switchActive: {
    backgroundColor: '#22c55e',
  },
  switchText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  modalActions: {
    flexDirection: 'row',
  },
  modalBtn: {
    flex: 1,
    alignItems: 'center',
    borderRadius: 10,
    paddingVertical: 13,
  },
  cancelBtn: {
    backgroundColor: '#e2e8f0',
    marginRight: 10,
  },
  saveBtn: {
    backgroundColor: '#0d47a1',
  },
  modalBtnText: {
    color: '#0f172a',
    fontSize: 15,
    fontWeight: '700',
  },
  saveBtnText: {
    color: '#ffffff',
  },
});
