import { ConflictError, NotFoundError, ValidationError } from '../../shared/errors.js';
import { CATEGORY_GROUPS, GROUP_ORDER, normalizeCategoryId } from '../../shared/types.js';
import type { CategoryDTO, CreateCategoryInput, UpdateCategoryInput } from './categories.model.js';
import type { CategoriesRepository } from './categories.repository.js';

function slugify(label: string): string {
    return label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 32);
}

export class CategoriesService {
    constructor(private readonly repo: CategoriesRepository) {}

    list() {
        const categories = this.repo.findAll();
        const groups = GROUP_ORDER.map((groupId) => ({
            ...CATEGORY_GROUPS[groupId],
            categories: categories.filter((c) => c.group === groupId),
        }));
        return { categories, groups };
    }

    listFlat(): CategoryDTO[] {
        return this.repo.findAll();
    }

    getById(id: string): CategoryDTO {
        const normalized = normalizeCategoryId(id);
        const cat = this.repo.findById(normalized);
        if (!cat) throw new NotFoundError(`Category "${id}" not found`);
        return cat;
    }

    ensureExists(id: string): string {
        const normalized = normalizeCategoryId(id);
        if (!this.repo.findById(normalized)) {
            throw new ValidationError(`Unknown category "${id}"`);
        }
        return normalized;
    }

    create(input: CreateCategoryInput): CategoryDTO {
        const base = slugify(input.label);
        if (!base) throw new ValidationError('Category name must include letters or numbers');
        const id = `custom_${base}`;
        if (this.repo.findById(id) || this.repo.findById(base)) {
            throw new ConflictError(`A category similar to "${input.label}" already exists`);
        }

        const cat: CategoryDTO = {
            id,
            label: input.label,
            group: input.group,
            color: input.color,
            icon: input.icon,
            defaultShare: 0,
            isFixed: input.isFixed,
            isSystem: false,
            sortOrder: 500,
            createdAt: new Date().toISOString(),
        };
        return this.repo.create(cat);
    }

    update(id: string, input: UpdateCategoryInput): CategoryDTO {
        const existing = this.getById(id);
        return this.repo.update(existing.id, input);
    }

    delete(id: string, reassign = true): { deletedId: string; reassignedTo: string | null } {
        const existing = this.repo.findById(id);
        if (!existing) throw new NotFoundError(`Category "${id}" not found`);
        if (existing.isSystem) {
            throw new ValidationError('Built-in categories cannot be deleted');
        }
        const usage = this.repo.countUsage(id);
        if (usage > 0 && !reassign) {
            throw new ConflictError('Category is in use by existing records');
        }
        if (usage > 0) {
            this.repo.reassignAndDelete(id, 'others');
            return { deletedId: id, reassignedTo: 'others' };
        }
        this.repo.delete(id);
        return { deletedId: id, reassignedTo: null };
    }
}
