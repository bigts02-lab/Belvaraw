import React, { useMemo, useState } from 'react';
import { Eye, EyeOff, FolderPlus, Search, Trash2 } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { DepartmentKey, StoreCategoryItem } from '../types';
import { matchesCatalogCategory } from '../utils/catalogFilter';
import { createCategorySlug } from '../utils/paymentConfig';
import { TwoStepDeleteModal } from './TwoStepDeleteModal';

const DEPARTMENT_LABELS: Record<DepartmentKey, string> = {
  men: 'Men',
  women: 'Women',
  accessories: 'Accessories',
};

export function AdminCategoriesPanel() {
  const {
    products,
    storeSettings,
    addStoreCategory,
    toggleStoreCategoryVisibility,
    removeStoreCategory,
  } = useStore();

  const categories = storeSettings.categories;
  const [categorySection, setCategorySection] = useState<'directory' | 'add'>('directory');
  const [departmentFilter, setDepartmentFilter] = useState<'all' | DepartmentKey>('all');
  const [search, setSearch] = useState('');

  // Add Category Form State
  const [newLabel, setNewLabel] = useState('');
  const [newDepartment, setNewDepartment] = useState<DepartmentKey>('men');
  const [formError, setFormError] = useState('');
  const [formNotice, setFormNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [pendingDeleteCategory, setPendingDeleteCategory] = useState<StoreCategoryItem | null>(
    null
  );

  const visibleCount = useMemo(() => categories.filter((c) => !c.hidden).length, [categories]);
  const hiddenCount = categories.length - visibleCount;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return categories.filter((cat) => {
      if (departmentFilter !== 'all' && cat.department !== departmentFilter) return false;
      if (
        q &&
        !cat.label.toLowerCase().includes(q) &&
        !cat.slug.toLowerCase().includes(q) &&
        !DEPARTMENT_LABELS[cat.department].toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [categories, departmentFilter, search]);

  const productCountByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const cat of categories) {
      const count = products.filter((p) => matchesCatalogCategory(p, cat.slug, categories)).length;
      map.set(cat.id, count);
    }
    return map;
  }, [categories, products]);

  const previewSlug = newLabel.trim() ? createCategorySlug(newLabel, newDepartment) : '';

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormNotice('');
    if (!newLabel.trim()) {
      setFormError('Enter a category name before adding.');
      return;
    }
    setSubmitting(true);
    const res = await addStoreCategory({
      label: newLabel,
      department: newDepartment,
    });
    setSubmitting(false);
    if (!res.ok) {
      setFormError(res.error || 'Could not add category.');
      return;
    }
    setFormNotice(`Added "${newLabel.trim()}" to ${DEPARTMENT_LABELS[newDepartment]} navigation.`);
    setNewLabel('');
  };

  return (
    <div className="space-y-6">
      {/* Top Workspace Section Selector Bar */}
      <div className="bg-white border border-[#E2E8F0] px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Categories workspace sections"
          className="flex flex-wrap items-center gap-1.5"
        >
          {(
            [
              { id: 'directory', label: `1. Categories Directory (${categories.length})` },
              { id: 'add', label: '2. Add New Category' },
            ] as const
          ).map((tab) => {
            const active = categorySection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategorySection(tab.id)}
                className={`h-9 px-3.5 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors inline-flex items-center gap-1.5 cursor-pointer border ${
                  active
                    ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                    : 'bg-[#F8FAFC] text-[#334155] border-[#E2E8F0] hover:border-[#0A0A0A] hover:text-[#0A0A0A]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <div className="text-xs font-mono text-[#475569] tabular-nums">
          <strong className="text-[#1D4ED8]">{visibleCount} visible</strong> · {hiddenCount} hidden
        </div>
      </div>

      {/* Add Category Card */}
      {categorySection === 'add' && (
      <section className="bg-white border border-[#E2E8F0] p-6">
        <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0A0A0A]">
              Add Store Category
            </h2>
            <p className="text-sm text-[#475569] mt-0.5">
              New categories immediately appear inside their chosen department sub-menu in the Store Menu and when publishing new drops.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCategorySection('directory')}
            className="text-xs font-semibold text-[#1D4ED8] underline underline-offset-4 cursor-pointer self-start sm:self-center shrink-0"
          >
            View All Categories ({categories.length})
          </button>
        </div>

        {formError && (
          <div role="alert" className="mb-4 p-3 bg-red-50 border border-red-200 text-sm text-red-800">
            {formError}
          </div>
        )}
        {formNotice && (
          <div className="mb-4 p-3 bg-[#EFF6FF] border border-[#93C5FD] text-sm text-[#1E3A8A]">
            {formNotice}
          </div>
        )}

        <form onSubmit={handleAddCategory} noValidate className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5">
            <label
              htmlFor="admin-cat-name"
              className="block text-sm font-medium text-[#0A0A0A] mb-1.5"
            >
              Category Name
            </label>
            <input
              id="admin-cat-name"
              type="text"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="e.g. Denim, Knitwear, Crossbody Bags"
              maxLength={48}
              className="w-full h-10 px-3.5 border border-[#CBD5E1] text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div className="md:col-span-4">
            <label
              htmlFor="admin-cat-dept"
              className="block text-sm font-medium text-[#0A0A0A] mb-1.5"
            >
              Department Sub-Menu
            </label>
            <select
              id="admin-cat-dept"
              value={newDepartment}
              onChange={(e) => setNewDepartment(e.target.value as DepartmentKey)}
              className="w-full h-10 px-3.5 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
            >
              <option value="men">Men</option>
              <option value="women">Women</option>
              <option value="accessories">Accessories</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <button
              type="submit"
              disabled={submitting}
              className="w-full h-10 px-4 bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <FolderPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Add Category</span>
            </button>
          </div>
        </form>

        {previewSlug && (
          <p className="mt-2.5 text-xs font-mono text-[#475569]">
            Catalog filter key: <span className="text-[#1D4ED8] font-semibold">{previewSlug}</span>
          </p>
        )}
      </section>
      )}

      {/* Filter Toolbar & Managed Categories Table */}
      {categorySection === 'directory' && (
      <section className="space-y-4">
        {/* KPI Summary Strip */}
        <div aria-label="Category summary metrics" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-[#E2E8F0] p-4">
            <p className="text-xs font-medium text-[#475569]">Total Categories</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#0A0A0A]">
              {categories.length}
            </p>
            <p className="mt-0.5 text-xs text-[#64748B]">Across Men, Women &amp; Accessories</p>
          </div>

          <div className="bg-white border border-[#E2E8F0] p-4">
            <p className="text-xs font-medium text-[#475569]">Visible in Store Menu</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#1D4ED8]">
              {visibleCount}
            </p>
            <p className="mt-0.5 text-xs text-[#64748B]">Live for shoppers in sub-menus</p>
          </div>

          <div className="bg-white border border-[#E2E8F0] p-4">
            <p className="text-xs font-medium text-[#475569]">Hidden Categories</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#475569]">
              {hiddenCount}
            </p>
            <p className="mt-0.5 text-xs text-[#64748B]">Paused without deleting products</p>
          </div>
        </div>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: 'all', label: `All (${categories.length})` },
                {
                  key: 'men',
                  label: `Men (${categories.filter((c) => c.department === 'men').length})`,
                },
                {
                  key: 'women',
                  label: `Women (${categories.filter((c) => c.department === 'women').length})`,
                },
                {
                  key: 'accessories',
                  label: `Accessories (${categories.filter((c) => c.department === 'accessories').length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setDepartmentFilter(tab.key)}
                className={`px-3.5 py-2 text-sm font-medium border transition-colors cursor-pointer ${
                  departmentFilter === tab.key
                    ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                    : 'bg-white text-[#334155] border-[#CBD5E1] hover:border-[#1D4ED8] hover:text-[#1D4ED8]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search categories..."
              aria-label="Search categories"
              className="w-full h-10 pl-9 pr-3 bg-white border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] overflow-x-auto">
          {filtered.length === 0 ? (
            <div className="p-12 text-center text-sm text-[#475569]">
              No categories match your current filter.
            </div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#334155]">
                  <th className="py-3.5 px-5">Category</th>
                  <th className="py-3.5 px-4">Department</th>
                  <th className="py-3.5 px-4">Filter Slug</th>
                  <th className="py-3.5 px-4 text-right">Products</th>
                  <th className="py-3.5 px-4">Storefront Status</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {filtered.map((cat) => {
                  const prodCount = productCountByCategory.get(cat.id) ?? 0;
                  return (
                    <tr
                      key={cat.id}
                      className={`transition-colors ${
                        cat.hidden ? 'bg-[#F8FAFC] text-[#64748B]' : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <td className="py-3.5 px-5 font-semibold text-[#0A0A0A]">
                        <span className={cat.hidden ? 'line-through text-[#64748B]' : ''}>
                          {cat.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-sm text-[#334155]">
                        {DEPARTMENT_LABELS[cat.department]}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#64748B]">
                        {cat.slug}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-right text-[#0A0A0A]">
                        {prodCount}
                      </td>
                      <td className="py-3.5 px-4">
                        {cat.hidden ? (
                          <span className="text-xs font-semibold text-[#64748B]">Hidden</span>
                        ) : (
                          <span className="text-xs font-semibold text-[#1D4ED8]">Visible</span>
                        )}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => toggleStoreCategoryVisibility(cat.id)}
                            aria-label={`${cat.hidden ? 'Show' : 'Hide'} ${cat.label}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#CBD5E1] bg-white text-xs font-medium text-[#0A0A0A] hover:border-[#1D4ED8] hover:text-[#1D4ED8] cursor-pointer"
                          >
                            {cat.hidden ? (
                              <>
                                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                Show
                              </>
                            ) : (
                              <>
                                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                                Hide
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => setPendingDeleteCategory(cat)}
                            aria-label={`Remove ${cat.label}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-red-200 bg-white text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Remove
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
      )}

      <TwoStepDeleteModal
        open={pendingDeleteCategory !== null}
        itemLabel={
          pendingDeleteCategory
            ? `category "${pendingDeleteCategory.label}"`
            : 'this store category'
        }
        stepOneHeadline={
          pendingDeleteCategory
            ? `Are you sure you want to permanently remove "${pendingDeleteCategory.label}"?`
            : 'Are you sure you want to remove this category?'
        }
        stepOneDescription="This will remove the category from your storefront navigation menus. You will be asked for a final typed verification word on the next step."
        confirmButtonLabel="Permanently Remove Category"
        busyButtonLabel="Removing Category..."
        onCancel={() => setPendingDeleteCategory(null)}
        onConfirmDelete={async () => {
          if (!pendingDeleteCategory) return;
          await removeStoreCategory(pendingDeleteCategory.id);
          setPendingDeleteCategory(null);
        }}
      />
    </div>
  );
}
