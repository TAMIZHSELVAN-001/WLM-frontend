export type AdminIdentifier = number | string;

export type AdminUser = {
  user_id: AdminIdentifier;
  name: string;
  e_mail: string;
  mobile_no?: string | null;
  is_active: boolean;
  tank_count?: number;
  is_admin?: boolean;
};

export type AdminTank = {
  tank_id: AdminIdentifier;
  user_id: AdminIdentifier;
  user_name: string;
  e_mail: string;
  tank_name: string;
  capacity_liters: number;
  height_cm: number;
  location?: string | null;
  description?: string | null;
  is_active: boolean;
  deleted_at?: string | null;
  current_level: number | null;
};

export type AdminStats = {
  users: {
    active: number;
    total: number;
  };
  tanks: {
    active: number;
    total: number;
  };
  readings_today: number;
  critical_alerts: number;
};

export type AdminUserForm = {
  name: string;
  e_mail: string;
  mobile_no: string;
  is_active: boolean;
  is_admin: boolean;
};

export type NewAdminUserForm = AdminUserForm & {
  password: string;
};

export type NewTankForm = {
  tank_name: string;
  capacity_liters: string;
  height_cm: string;
  location: string;
  description: string;
};

export type AdminTankForm = NewTankForm & {
  is_active: boolean;
};

export type CreateTankPayload = {
  user_id: AdminIdentifier;
  tank_name: string;
  capacity_liters: number;
  height_cm: number;
  location: string | null;
  description: string | null;
};

export type UpdateTankPayload = {
  tank_name: string;
  capacity_liters: number;
  height_cm: number;
  location: string | null;
  description: string | null;
  is_active: boolean;
};

export type UpdateUserPayload = AdminUserForm;

export type CreateUserPayload = NewAdminUserForm;
