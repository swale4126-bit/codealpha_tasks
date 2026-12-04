import { query } from '../config/db.js';

function mapCategory(row) {
  if (!row) return null;
  return {
    id: row.id,
    parentId: row.parent_id || null,
    parentName: row.parent_name || null,
    parentSlug: row.parent_slug || null,
    name: row.name,
    slug: row.slug,
    description: row.description,
    imageUrl: row.image_url,
    productCount: row.product_count !== undefined ? Number(row.product_count) : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function findAllCategories() {
  const result = await query(
    `SELECT c.id, c.parent_id, c.name, c.slug, c.description, c.image_url, c.created_at, c.updated_at,
            pc.name AS parent_name,
            pc.slug AS parent_slug,
            COUNT(p.id) FILTER (
              WHERE p.status = 'active' AND p.is_active = TRUE AND p.deleted_at IS NULL
            )::int AS product_count
     FROM categories c
     LEFT JOIN categories pc ON pc.id = c.parent_id
     LEFT JOIN products p ON p.category_id = c.id
     GROUP BY c.id, pc.name, pc.slug
     ORDER BY COALESCE(pc.name, c.name) ASC,
              CASE WHEN c.parent_id IS NULL THEN 0 ELSE 1 END ASC,
              c.name ASC`
  );
  return result.rows.map(mapCategory);
}

export async function findCategoryBySlug(slug) {
  const result = await query(
    `SELECT c.id, c.parent_id, c.name, c.slug, c.description, c.image_url, c.created_at, c.updated_at,
            pc.name AS parent_name,
            pc.slug AS parent_slug,
            COUNT(p.id) FILTER (
              WHERE p.status = 'active' AND p.is_active = TRUE AND p.deleted_at IS NULL
            )::int AS product_count
     FROM categories c
     LEFT JOIN categories pc ON pc.id = c.parent_id
     LEFT JOIN products p ON p.category_id = c.id
     WHERE c.slug = $1
     GROUP BY c.id, pc.name, pc.slug`,
    [slug]
  );
  return mapCategory(result.rows[0]);
}

export async function findCategoryById(id) {
  const result = await query(
    `SELECT c.id, c.parent_id, c.name, c.slug, c.description, c.image_url, c.created_at, c.updated_at,
            pc.name AS parent_name,
            pc.slug AS parent_slug
     FROM categories c
     LEFT JOIN categories pc ON pc.id = c.parent_id
     WHERE c.id = $1`,
    [id]
  );
  return mapCategory(result.rows[0]);
}

export async function createCategory({ name, slug, description = null, imageUrl = null, parentId = null }) {
  const result = await query(
    `INSERT INTO categories (name, slug, description, image_url, parent_id)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [
      name.trim(),
      slug,
      description ? description.trim() : null,
      imageUrl ? imageUrl.trim() : null,
      parentId || null,
    ]
  );
  return findCategoryById(result.rows[0].id);
}

export async function updateCategory(id, { name, slug, description, imageUrl, parentId }) {
  const current = await findCategoryById(id);
  if (!current) return null;

  const result = await query(
    `UPDATE categories
     SET name        = $1,
         slug        = $2,
         description = $3,
         image_url   = $4,
         parent_id   = $5
     WHERE id = $6
     RETURNING id`,
    [
      name !== undefined ? name.trim() : current.name,
      slug !== undefined ? slug : current.slug,
      description !== undefined ? (description ? description.trim() : null) : current.description,
      imageUrl !== undefined ? (imageUrl ? imageUrl.trim() : null) : current.imageUrl,
      parentId !== undefined ? parentId || null : current.parentId,
      id,
    ]
  );
  if (result.rowCount === 0) return null;
  return findCategoryById(id);
}

export async function countProductsInCategory(categoryId) {
  const result = await query(
    `SELECT COUNT(*)::int AS total FROM products WHERE category_id = $1`,
    [categoryId]
  );
  return result.rows[0].total;
}

export async function countChildCategories(categoryId) {
  const result = await query(
    `SELECT COUNT(*)::int AS total FROM categories WHERE parent_id = $1`,
    [categoryId]
  );
  return result.rows[0].total;
}

export async function deleteCategoryById(id) {
  const result = await query(`DELETE FROM categories WHERE id = $1 RETURNING id`, [id]);
  return result.rowCount > 0;
}
