-- Busca nas reuniões (título + tudo o que foi dito), ignorando acentos. rowid = reunioes.id
CREATE VIRTUAL TABLE `reunioes_fts` USING fts5(titulo, texto, tokenize='unicode61 remove_diacritics 2');
