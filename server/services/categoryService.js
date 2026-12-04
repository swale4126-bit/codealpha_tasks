import AppError from '../utils/AppError.js';
import slugify from '../utils/slugify.js';
import {
  countChildCategories,
  countProductsInCategory,
  createCategory,
  deleteCategoryById,
  findAllCategories,
  findCategoryById,
  findCategoryBySlug,
  updateCategory,
} from '../models/categoryModel.js';

export async function listCategories() {
  return findAllCategories();
}

export async function getCategoryBySlug(slug) {
  const category = await findCategoryBySlug(slug);
  if (!category) {
    throw new AppError(404, 'Category not found.');
  }
  return category;
}

export async function addCategory({ name, description, imageUrl, parentId = null }) {
  const slug = slugify(name);
  if (!slug) {
    throw new AppError(400, 'Category name must contain alphanumeric characters.');
  }

  let normalizedParentId = null;
  if (parentId !== null && parentId !== undefined && parentId !== '') {
    normalizedParentId = Number(parentId);
    const parent = await findCategoryById(normalizedParentId);
    if (!parent) {
      throw new AppError(400, 'Selected parent category does not exist.');
    }
  }

  return createCategory({
    name,
    slug,
    description,
    imageUrl,
    parentId: normalizedParentId,
  });
}

export async function editCategory(id, { name, description, imageUrl, parentId }) {
  const existing = await findCategoryById(id);
  if (!existing) {
    throw new AppError(404, 'Category not found.');
  }

  let resolvedParentId = parentId;
  if (parentId !== undefined) {
    if (parentId === null || parentId === '') {
      resolvedParentId = null;
    } else {
      const numericParent = Number(parentId);
      if (numericParent === Number(id)) {
        throw new AppError(400, 'A category cannot be its own parent.');
      }
      const parent = await findCategoryById(numericParent);
      if (!parent) {
        throw new AppError(400, 'Selected parent category does not exist.');
      }
      // Prevent 2-hop cycle cleanly
      if (parent.parentId && Number(parent.parentId) === Number(id)) {
        throw new AppError(400, 'Circular category hierarchy is not allowed.');
      }
      resolvedParentId = numericParent;
    }
  }

  const nextSlug = name !== undefined ? slugify(name) : undefined;
  return updateCategory(id, {
    name,
    slug: nextSlug,
    description,
    imageUrl,
    parentId: resolvedParentId,
  });
}

export async function removeCategory(id) {
  const existing = await findCategoryById(id);
  if (!existing) {
    throw new AppError(404, 'Category not found.');
  }

  const productCount = await countProductsInCategory(id);
  if (productCount > 0) {
    throw new AppError(
      409,
      `Cannot delete category "${existing.name}" because ${productCount} product(s) still reference it. Reassign those products first.`
    );
  }

  const childCount = await countChildCategories(id);
  if (childCount > 0) {
    throw new AppError(
      409,
      `Cannot delete category "${existing.name}" because ${childCount} subcategory(ies) still reference it. Reassign or remove subcategories first.`
    );
  }

  await deleteCategoryById(id);
}
