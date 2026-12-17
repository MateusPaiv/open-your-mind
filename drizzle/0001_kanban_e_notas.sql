CREATE TABLE `cartoes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`quadro_id` integer NOT NULL,
	`coluna_id` integer NOT NULL,
	`titulo` text NOT NULL,
	`descricao` text,
	`prazo` text,
	`prioridade` text,
	`posicao` real DEFAULT 0 NOT NULL,
	`arquivado` integer DEFAULT false NOT NULL,
	`criado_em` text NOT NULL,
	`atualizado_em` text NOT NULL,
	`concluido_em` text,
	FOREIGN KEY (`quadro_id`) REFERENCES `quadros`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`coluna_id`) REFERENCES `colunas`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `cartoes_coluna_idx` ON `cartoes` (`coluna_id`);--> statement-breakpoint
CREATE INDEX `cartoes_prazo_idx` ON `cartoes` (`prazo`);--> statement-breakpoint
CREATE TABLE `cartoes_etiquetas` (
	`cartao_id` integer NOT NULL,
	`etiqueta_id` integer NOT NULL,
	PRIMARY KEY(`cartao_id`, `etiqueta_id`),
	FOREIGN KEY (`cartao_id`) REFERENCES `cartoes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`etiqueta_id`) REFERENCES `etiquetas`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `checklist_itens` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`cartao_id` integer NOT NULL,
	`texto` text NOT NULL,
	`feito` integer DEFAULT false NOT NULL,
	`posicao` real DEFAULT 0 NOT NULL,
	FOREIGN KEY (`cartao_id`) REFERENCES `cartoes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `checklist_cartao_idx` ON `checklist_itens` (`cartao_id`);--> statement-breakpoint
CREATE TABLE `colunas` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`quadro_id` integer NOT NULL,
	`nome` text NOT NULL,
	`posicao` real DEFAULT 0 NOT NULL,
	`finaliza` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`quadro_id`) REFERENCES `quadros`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `colunas_quadro_idx` ON `colunas` (`quadro_id`);--> statement-breakpoint
CREATE TABLE `etiquetas` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nome` text NOT NULL,
	`cor` text DEFAULT 'cinza' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `etiquetas_nome_unique` ON `etiquetas` (`nome`);--> statement-breakpoint
CREATE TABLE `links_notas` (
	`origem_id` integer NOT NULL,
	`destino_id` integer NOT NULL,
	PRIMARY KEY(`origem_id`, `destino_id`),
	FOREIGN KEY (`origem_id`) REFERENCES `notas`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`destino_id`) REFERENCES `notas`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `links_destino_idx` ON `links_notas` (`destino_id`);--> statement-breakpoint
CREATE TABLE `notas` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`titulo` text DEFAULT '' NOT NULL,
	`pasta_id` integer,
	`conteudo` text DEFAULT '' NOT NULL,
	`texto` text DEFAULT '' NOT NULL,
	`fixada` integer DEFAULT false NOT NULL,
	`diaria` text,
	`criado_em` text NOT NULL,
	`atualizado_em` text NOT NULL,
	`excluida_em` text,
	FOREIGN KEY (`pasta_id`) REFERENCES `pastas`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `notas_diaria_unique` ON `notas` (`diaria`);--> statement-breakpoint
CREATE INDEX `notas_pasta_idx` ON `notas` (`pasta_id`);--> statement-breakpoint
CREATE INDEX `notas_atualizado_idx` ON `notas` (`atualizado_em`);--> statement-breakpoint
CREATE TABLE `notas_etiquetas` (
	`nota_id` integer NOT NULL,
	`etiqueta` text NOT NULL,
	PRIMARY KEY(`nota_id`, `etiqueta`),
	FOREIGN KEY (`nota_id`) REFERENCES `notas`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `notas_etiquetas_idx` ON `notas_etiquetas` (`etiqueta`);--> statement-breakpoint
CREATE TABLE `pastas` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nome` text NOT NULL,
	`pai_id` integer,
	`posicao` real DEFAULT 0 NOT NULL,
	`especial` text
);
--> statement-breakpoint
CREATE TABLE `quadros` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nome` text NOT NULL,
	`cor` text DEFAULT 'violeta' NOT NULL,
	`posicao` real DEFAULT 0 NOT NULL,
	`padrao` integer DEFAULT false NOT NULL,
	`arquivado` integer DEFAULT false NOT NULL,
	`criado_em` text NOT NULL,
	`atualizado_em` text NOT NULL
);
