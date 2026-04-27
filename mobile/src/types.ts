export type Assignment = {
  id: number;
  user_id: number;
  user_name: string;
  task: string;
  status: 'pending' | 'done' | 'excused' | 'penalised' | 'missed';
  photo_url: string | null;
  is_penalty_task: 0 | 1;
  completed_at: string | null;
};

export type Vote = {
  offender_id: number;
  voter_id: number;
  choice: 'excuse' | 'penalise';
};

export type Week = {
  id: string;
  start_date: string;
  voting_deadline: string | null;
  closed: 0 | 1;
  assignments: Assignment[];
  votes: Vote[];
};

export type RoomMate = {
  id: number;
  name: string;
  rotation_idx: number;
  on_vacation?: boolean;
};

export type ShoppingItem = {
  id: number;
  name: string;
  note: string | null;
  added_by: number;
  status: 'open' | 'claimed' | 'bought' | 'archived';
  claimed_by: number | null;
  cost_cents: number | null;
  receipt_url: string | null;
  bought_at: string | null;
  splits: {
    user_id: number;
    user_name: string;
    share_cents: number;
    paid: 0 | 1;
    paid_at: string | null;
  }[];
};

export type BalancesResp = {
  users: { id: number; name: string }[];
  debts: { from: number; to: number; amount_cents: number }[];
  me: { totalOwedToMe: number; totalIOwe: number; net: number };
};
