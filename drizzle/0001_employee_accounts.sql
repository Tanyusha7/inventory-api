ALTER TABLE `accounts` ADD `deactivated` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `accounts` ADD `created_by` integer REFERENCES accounts(id);