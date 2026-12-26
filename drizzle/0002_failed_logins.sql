CREATE TABLE `failed_logins` (
	`username` text PRIMARY KEY NOT NULL,
	`failed_at` text NOT NULL,
	`blocked_until` integer
);
