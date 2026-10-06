"use client";

import { useState, useEffect } from "react";
import { X, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addUserSkill } from "@/lib/actions/skills";

// Type matching our catalog DB entry
type SkillCatalogEntry = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  category: string;
  icon_name: string | null;
  is_active: boolean;
};

interface AddSkillDialogProps {
  isOpen: boolean;
  onClose: () => void;
  catalog: SkillCatalogEntry[];
  onSkillAdded: () => void;
}

export function AddSkillDialog({ isOpen, onClose, catalog, onSkillAdded }: AddSkillDialogProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset state when opened
  useEffect(() => {
    if (isOpen) {
      setSearchQuery("");
      setError(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const filteredCatalog = catalog.filter((skill) =>
    skill.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    skill.category.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const categories = Array.from(new Set(filteredCatalog.map(s => s.category))).sort();

  const handleAddSkill = async (skill: SkillCatalogEntry) => {
    setIsSubmitting(true);
    setError(null);
    
    try {
      const result = await addUserSkill({
        name: skill.name,
        category: skill.category,
      });
      
      if (result.error) {
        setError(result.error);
      } else {
        onSkillAdded();
        onClose();
      }
    } catch (err) {
      setError("An unexpected error occurred");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-0">
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm transition-opacity dark:bg-black/70"
        onClick={onClose}
      />
      
      {/* Modal */}
      <div className="relative w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200 animate-in fade-in zoom-in-95 duration-200 dark:bg-slate-900 dark:ring-slate-800">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Add Skill</h2>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        
        <div className="p-6">
          <div className="relative mb-6">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <Input
              type="text"
              placeholder="Search for a skill (e.g. Next.js, Figma)..."
              className="pl-9 bg-slate-50 border-slate-200 focus:bg-white dark:bg-slate-800/60 dark:border-slate-700 dark:focus:bg-slate-900"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          {error && (
            <div className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/60 dark:text-red-300 border border-red-200 dark:border-red-900">
              {error}
            </div>
          )}

          <div className="max-h-[400px] overflow-y-auto pr-2 space-y-6 custom-scrollbar">
            {categories.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No skills found matching &quot;{searchQuery}&quot;
              </div>
            ) : (
              categories.map(category => (
                <div key={category}>
                  <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {category}
                  </h3>
                  <div className="grid gap-2">
                    {filteredCatalog
                      .filter(skill => skill.category === category)
                      .map(skill => (
                        <div
                          key={skill.id}
                          className="group flex items-center justify-between rounded-xl border border-slate-100 bg-white p-3 transition-all hover:border-indigo-200 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-indigo-800"
                        >
                          <div>
                            <div className="font-medium text-slate-900 text-sm dark:text-slate-100">{skill.name}</div>
                            {skill.description && (
                              <div className="text-xs text-slate-500 mt-0.5 line-clamp-1 dark:text-slate-400">
                                {skill.description}
                              </div>
                            )}
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            className="opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100 ml-4 shrink-0 text-xs h-8"
                            onClick={() => handleAddSkill(skill)}
                            disabled={isSubmitting}
                          >
                            Add
                          </Button>
                        </div>
                      ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
