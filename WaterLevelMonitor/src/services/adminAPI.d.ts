import type {
  AdminIdentifier,
  AdminStats,
  AdminTank,
  AdminUser,
  CreateTankPayload,
  CreateUserPayload,
  UpdateTankPayload,
  UpdateUserPayload,
} from '../types/admin';

export function checkAdminAccess(): Promise<boolean>;

export function getAdminStats(): Promise<{
  stats: AdminStats;
}>;

export function getAllUsers(
  page?: number,
  search?: string
): Promise<{
  data: AdminUser[];
}>;

export function createUser(userData: CreateUserPayload): Promise<unknown>;

export function getUserDetails(userId: AdminIdentifier): Promise<unknown>;

export function updateUser(
  userId: AdminIdentifier,
  updates: UpdateUserPayload
): Promise<unknown>;

export function deleteUser(userId: AdminIdentifier): Promise<unknown>;

export function getAllTanks(
  userId?: AdminIdentifier | null,
  page?: number,
  status?: 'active' | 'inactive' | 'deleted' | 'all'
): Promise<{
  data: AdminTank[];
}>;

export function createTank(tankData: CreateTankPayload): Promise<unknown>;

export function updateTank(
  tankId: AdminIdentifier,
  updates: UpdateTankPayload
): Promise<unknown>;

export function deleteTank(tankId: AdminIdentifier): Promise<unknown>;
