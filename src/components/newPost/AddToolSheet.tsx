"use client";

import Image from "next/image";
import { useEffect, useId, useState } from "react";
import { ArrowsLeftRight, Plus, X } from "@phosphor-icons/react";
import type { Hobby } from "@/shared/contracts/hobbies";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import IconButton from "@/components/ui/IconButton";
import Input from "@/components/ui/Input";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Sheet from "@/components/ui/Sheet";
import Toggle from "@/components/ui/Toggle";
import {
  ITEM_CONDITION_LABELS,
  ITEM_CONDITIONS,
  ITEM_NAME_MAX,
  LOOKING_FOR_MAX,
  type Category,
  type ItemCondition,
} from "@/shared/contracts/items";
import { fetchCategories } from "./newPostApi";
import { ACCEPTED_PHOTO_TYPES, MAX_PHOTO_BYTES, pickPhoto, type PickedPhoto, type ToolDraft } from "./photos";

// Labels come from the shared contract, so every screen says "Well loved" for "worn".
const CONDITIONS = ITEM_CONDITIONS.map((value) => ({ value, label: ITEM_CONDITION_LABELS[value] }));

type AddToolSheetProps = {
  open: boolean;
  onClose: () => void;
  onAdd: (tool: ToolDraft) => void;
  // The post's hobby. Categories come from it (GET /api/categories?hobby=).
  hobby: Hobby;
};

// "Add a tool" sheet (ITEM-01, ITEM-02). Rendered only while open, so each
// time it opens the form starts empty. It sits inside the new post <form>,
// and forms can't nest, so this one is a plain group with its own validation.
export default function AddToolSheet({ open, onClose, onAdd, hobby }: AddToolSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} label="Add a tool">
      {open && <AddToolForm onClose={onClose} onAdd={onAdd} hobby={hobby} />}
    </Sheet>
  );
}

// Nothing is saved here: the tool is uploaded and created when the post is
// shared (NewPostFlow), so closing the post leaves no half-made gear behind.
function AddToolForm({ onClose, onAdd, hobby }: Omit<AddToolSheetProps, "open">) {
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [categoryError, setCategoryError] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [condition, setCondition] = useState<ItemCondition>("good");
  const [upForTrade, setUpForTrade] = useState(true);
  const [name, setName] = useState("");
  const [lookingFor, setLookingFor] = useState("");
  const [nameError, setNameError] = useState("");
  const [photoError, setPhotoError] = useState("");
  const photoInputId = useId();

  useEffect(() => {
    let active = true;
    void fetchCategories(hobby.slug).then((result) => {
      if (!active) return;
      if (result.ok) {
        setCategories(result.data);
        setCategoryId(result.data[0]?.id ?? "");
      } else setCategoryError(result.message);
    });
    return () => {
      active = false;
    };
  }, [hobby.slug]);

  function addTool() {
    const category = categories?.find((item) => item.id === categoryId);
    const missingName = !name.trim();
    if (missingName) setNameError("Give the tool a name so people know what it is.");
    if (!photo) setPhotoError("Add a photo of the tool so people can see its condition.");
    if (missingName || !photo || !category) return;
    onAdd({
      key: photo.id,
      name: name.trim(),
      categoryId: category.id,
      categoryName: category.name,
      condition,
      upForTrade,
      lookingFor: upForTrade ? lookingFor.trim() : "",
      photo,
    });
    onClose();
  }

  return (
    <div
      role="group"
      aria-label="Add a tool"
      className="flex flex-col gap-3.5"
      // Enter in a field adds the tool instead of submitting the whole post.
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
          event.preventDefault();
          addTool();
        }
      }}
    >
      <div className="flex items-center">
        <h2 className="font-display text-display-m text-brand-plum">Add a tool</h2>
        <IconButton label="Close" className="ml-auto" onClick={onClose}>
          <X size={20} weight="bold" aria-hidden />
        </IconButton>
      </div>

      <div className="flex items-center gap-3">
        <label
          htmlFor={photoInputId}
          className="relative flex size-14 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border-[1.5px] border-dashed border-brand-plum bg-brand-lavender-soft text-brand-plum"
        >
          {photo ? (
            <Image src={photo.url} alt="Tool photo preview" fill sizes="56px" className="object-cover" />
          ) : (
            <Plus size={20} weight="bold" aria-hidden />
          )}
          <span className="sr-only">Add a photo of the tool</span>
        </label>
        <input
          id={photoInputId}
          type="file"
          accept={ACCEPTED_PHOTO_TYPES}
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            if (file.size > MAX_PHOTO_BYTES) {
              setPhotoError(`That photo is over ${MAX_PHOTO_BYTES / 1024 / 1024} MB. Try a smaller one.`);
              return;
            }
            if (photo) URL.revokeObjectURL(photo.url);
            setPhoto(pickPhoto(file));
            setPhotoError("");
          }}
        />
        <p className="text-caption text-ink-600">Add a clear photo of the tool itself, not just what you made with it.</p>
      </div>
      {photoError && (
        <p role="alert" className="-mt-2 text-body-s text-status-danger">
          {photoError}
        </p>
      )}

      <Input
        label="Tool name"
        placeholder="e.g. Shimpo Aspire pottery wheel"
        maxLength={ITEM_NAME_MAX}
        value={name}
        error={nameError}
        onChange={(event) => {
          setName(event.target.value);
          setNameError("");
        }}
      />

      <div className="flex flex-col gap-2">
        <p id="category-label" className="text-label-s text-ink-600">
          Category
        </p>
        {categoryError ? (
          <p role="alert" className="text-body-s text-status-danger">
            {categoryError}
          </p>
        ) : categories === null ? (
          <p className="text-body-s text-ink-400">Loading categories…</p>
        ) : (
          <div role="group" aria-labelledby="category-label" className="flex flex-wrap gap-2">
            {categories.map((item) => (
              <Chip key={item.id} selected={categoryId === item.id} onClick={() => setCategoryId(item.id)}>
                {item.name}
              </Chip>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-label-s text-ink-600">Condition</p>
        <SegmentedControl label="Condition" options={CONDITIONS} value={condition} onChange={setCondition} />
      </div>

      <div className="flex items-center gap-2.5 rounded-input bg-brand-lavender-soft px-3.5 py-3">
        <ArrowsLeftRight size={18} weight="bold" className="shrink-0 text-brand-plum" aria-hidden />
        <span className="flex flex-1 flex-col gap-px">
          <span id="up-for-trade-label" className="text-body-m font-bold text-ink-900">
            Up for trade
          </span>
          <span className="text-caption text-ink-600">Others can propose a trade for this tool</span>
        </span>
        <Toggle checked={upForTrade} onCheckedChange={setUpForTrade} aria-labelledby="up-for-trade-label" />
      </div>

      {upForTrade && (
        <div className="flex flex-col gap-1.5">
          <Input
            label="Looking for (optional)"
            placeholder="e.g. Film camera, or trade +PHP 1,500"
            maxLength={LOOKING_FOR_MAX}
            value={lookingFor}
            onChange={(event) => setLookingFor(event.target.value)}
          />
          <p className="text-caption text-ink-400">
            Say upfront what you&apos;d take in return so offers start closer to a yes.
          </p>
        </div>
      )}

      <Button fullWidth onClick={addTool} disabled={!categories || categories.length === 0}>
        Add tool
      </Button>
    </div>
  );
}
