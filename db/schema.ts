import { boolean, integer, jsonb, numeric, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial().primaryKey(),
  username: text().notNull().unique(),
  email: text().notNull().unique(),
  passwordHash: text("password_hash").notNull().default("demo-only"),
  referralCode: text("referral_code").notNull().unique(),
  isAdmin: boolean("is_admin").notNull().default(false),
  mainBalance: numeric("main_balance", { precision: 14, scale: 2 }).notNull().default("0"),
  tradingBalance: numeric("trading_balance", { precision: 14, scale: 2 }).notNull().default("0"),
  withdrawableBalance: numeric("withdrawable_balance", { precision: 14, scale: 2 }).notNull().default("0"),
  firstTradeAt: timestamp("first_trade_at"),
  lastWithdrawalDate: text("last_withdrawal_date"),
  uplines: jsonb("uplines").notNull().default([]),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const deposits = pgTable("deposits", {
  id: serial().primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id),
  amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
  hash: text("hash").notNull().unique(),
  status: text("status").notNull().default("approved"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const withdrawals = pgTable("withdrawals", {
  id: serial().primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id),
  amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
  address: text("address").notNull(),
  status: text("status").notNull().default("approved"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const signals = pgTable("signals", {
  id: serial().primaryKey(),
  code: text("code").notNull().unique(),
  signalDate: text("signal_date").notNull(),
  session: text("session").notNull(),
  direction: text("direction").notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const trades = pgTable("trades", {
  id: serial().primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id),
  signalId: integer("signal_id").references(() => signals.id),
  amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
  profit: numeric("profit", { precision: 14, scale: 2 }).notNull(),
  direction: text("direction").notNull(),
  status: text("status").notNull().default("closed"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const rewards = pgTable("rewards", {
  id: serial().primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id),
  sourceUserId: integer("source_user_id").references(() => users.id),
  level: integer("level").notNull(),
  rewardType: text("reward_type").notNull(),
  amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const platformSettings = pgTable("platform_settings", {
  id: serial().primaryKey(),
  key: text("key").notNull().unique(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
