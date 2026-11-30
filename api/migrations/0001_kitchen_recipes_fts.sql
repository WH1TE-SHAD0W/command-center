-- Full-text index over recipe name, tags and ingredient names (KIT-008), ignoring accents.
-- Kept in step by triggers. Recipes are never removed (ADR 0009), so there is no trigger for that;
-- archived recipes are filtered out when searching.
CREATE VIRTUAL TABLE `kitchen_recipes_fts` USING fts5(
	`recipe_id` UNINDEXED,
	`name`,
	`tags`,
	`ingredients`,
	tokenize = 'unicode61 remove_diacritics 2'
);
--> statement-breakpoint
CREATE TRIGGER `kitchen_recipes_fts_insert` AFTER INSERT ON `kitchen_recipes`
BEGIN
	INSERT INTO `kitchen_recipes_fts` (`recipe_id`, `name`, `tags`, `ingredients`)
	VALUES (
		NEW.`id`,
		NEW.`name`,
		(SELECT group_concat(`value`, ' ') FROM json_each(NEW.`tags`)),
		(SELECT group_concat(json_extract(`value`, '$.name'), ' ') FROM json_each(NEW.`ingredients`))
	);
END;
--> statement-breakpoint
CREATE TRIGGER `kitchen_recipes_fts_update` AFTER UPDATE OF `name`, `tags`, `ingredients` ON `kitchen_recipes`
BEGIN
	UPDATE `kitchen_recipes_fts` SET
		`name` = NEW.`name`,
		`tags` = (SELECT group_concat(`value`, ' ') FROM json_each(NEW.`tags`)),
		`ingredients` = (SELECT group_concat(json_extract(`value`, '$.name'), ' ') FROM json_each(NEW.`ingredients`))
	WHERE `recipe_id` = NEW.`id`;
END;
--> statement-breakpoint
INSERT INTO `kitchen_recipes_fts` (`recipe_id`, `name`, `tags`, `ingredients`)
SELECT
	`id`,
	`name`,
	(SELECT group_concat(`value`, ' ') FROM json_each(`kitchen_recipes`.`tags`)),
	(SELECT group_concat(json_extract(`value`, '$.name'), ' ') FROM json_each(`kitchen_recipes`.`ingredients`))
FROM `kitchen_recipes`;
