import type {
  CategoryDto,
  CreateCategoryInput,
  CreateProjectInput,
  CreateUnitInput,
  ProjectDto,
  UnitDto,
  UpdateCategoryInput,
  UpdateProjectInput,
} from '@bengkelkit/shared';
import { AppError } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { isUniqueViolation } from '../../lib/prismaErrors.js';

/* ---------- Kategori ---------- */

export async function listCategories(): Promise<CategoryDto[]> {
  const rows = await prisma.category.findMany({
    orderBy: { name: 'asc' },
    include: { _count: { select: { items: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    codePrefix: r.codePrefix,
    itemCount: r._count.items,
  }));
}

export async function createCategory(input: CreateCategoryInput): Promise<CategoryDto> {
  try {
    const row = await prisma.category.create({
      data: { name: input.name, codePrefix: input.codePrefix },
    });
    return { id: row.id, name: row.name, codePrefix: row.codePrefix, itemCount: 0 };
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw AppError.conflict('CODE_TAKEN', 'Nama atau prefiks kategori sudah dipakai.');
    }
    throw err;
  }
}

export async function updateCategory(id: number, input: UpdateCategoryInput): Promise<CategoryDto> {
  const existing = await prisma.category.findUnique({
    where: { id },
    include: { _count: { select: { items: true } } },
  });
  if (!existing) throw AppError.notFound('Kategori tidak ditemukan.');

  if (
    input.codePrefix !== undefined &&
    input.codePrefix !== existing.codePrefix &&
    existing._count.items > 0
  ) {
    throw AppError.conflict(
      'CODE_TAKEN',
      'Prefiks tidak dapat diganti karena sudah dipakai oleh barang.',
    );
  }

  try {
    const row = await prisma.category.update({
      where: { id },
      data: { name: input.name, codePrefix: input.codePrefix },
    });
    return {
      id: row.id,
      name: row.name,
      codePrefix: row.codePrefix,
      itemCount: existing._count.items,
    };
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw AppError.conflict('CODE_TAKEN', 'Nama atau prefiks kategori sudah dipakai.');
    }
    throw err;
  }
}

/* ---------- Satuan ---------- */

export async function listUnits(): Promise<UnitDto[]> {
  return prisma.unit.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } });
}

export async function createUnit(input: CreateUnitInput): Promise<UnitDto> {
  try {
    return await prisma.unit.create({
      data: { name: input.name },
      select: { id: true, name: true },
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw AppError.conflict('CODE_TAKEN', 'Satuan tersebut sudah ada.');
    }
    throw err;
  }
}

/* ---------- Proyek ---------- */

export async function listProjects(active?: boolean): Promise<ProjectDto[]> {
  return prisma.project.findMany({
    where: active === undefined ? undefined : { isActive: active },
    orderBy: { name: 'asc' },
    select: { id: true, name: true, isActive: true },
  });
}

export async function createProject(input: CreateProjectInput): Promise<ProjectDto> {
  try {
    return await prisma.project.create({
      data: { name: input.name },
      select: { id: true, name: true, isActive: true },
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw AppError.conflict('CODE_TAKEN', 'Nama proyek sudah dipakai.');
    }
    throw err;
  }
}

export async function updateProject(id: number, input: UpdateProjectInput): Promise<ProjectDto> {
  const existing = await prisma.project.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw AppError.notFound('Proyek tidak ditemukan.');
  try {
    return await prisma.project.update({
      where: { id },
      data: { name: input.name, isActive: input.isActive },
      select: { id: true, name: true, isActive: true },
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw AppError.conflict('CODE_TAKEN', 'Nama proyek sudah dipakai.');
    }
    throw err;
  }
}
