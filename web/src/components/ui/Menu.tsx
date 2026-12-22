import { Menu as BaseMenu } from "@base-ui/react/menu";
import { useRef, useState, type ReactNode } from "react";
import { buttonClass } from "../Button";
import { CheckIcon } from "../icons";
import { useCloseRequest } from "./exit";

export interface MenuItem {
  label: string;
  detail?: string;
  onSelect: () => void;
  disabled?: boolean;
  selected?: boolean;
}

export interface MenuSection {
  label?: string;
  items: readonly MenuItem[];
}

export interface MenuProps {
  label: string;
  sections: readonly MenuSection[];
  trigger: ReactNode;
  triggerLabel?: string;
  triggerClassName?: string;
  align?: "start" | "end";
}

const LABEL_CLASS =
  "inline-flex flex-col items-center after:invisible after:pointer-events-none after:h-0 after:overflow-hidden after:font-semibold after:select-none after:content-[attr(data-label)]";
const POPUP_CLASS = [
  "flex max-w-[calc(100vw-16px)] min-w-menu flex-col rounded-control border border-hairline bg-surface py-2 text-ink shadow-float outline-none",
  "motion-safe:transition-[opacity,translate] motion-safe:duration-140 motion-safe:ease-out",
  "data-starting-style:-translate-y-1 data-starting-style:opacity-0 data-[side=top]:data-starting-style:translate-y-1",
  "data-ending-style:pointer-events-none data-ending-style:opacity-0 motion-safe:data-ending-style:duration-100 motion-safe:data-ending-style:ease-in",
  "data-chosen:transition-none",
].join(" ");
const LABEL_HEAD_CLASS = "px-4 pt-1.5 pb-0.5 text-label font-semibold text-muted";
const ITEM_CLASS =
  "flex min-h-10 cursor-default items-center gap-3 bg-transparent px-4 text-left text-meta text-ink select-none not-data-disabled:data-highlighted:bg-accent-tint-soft focus-visible:-outline-offset-2 data-disabled:text-muted max-md:min-h-(--size-touch) max-md:text-body";

const GAP = 4;
const MARGIN = 8;

export function Menu({ label, sections, trigger, triggerLabel, triggerClassName, align = "start" }: MenuProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const chosen = useRef<MenuItem | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [open, setOpen] = useState(false);
  useCloseRequest(open, () => setOpen(false));
  const choose = (item: MenuItem) => () => {
    chosen.current = item;
    setChoosing(true);
  };

  return (
    <BaseMenu.Root
      modal={false}
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setChoosing(false);
      }}
    >
      <BaseMenu.Trigger
        ref={triggerRef}
        className={triggerClassName ?? buttonClass({ variant: "secondary", size: "regular" })}
        aria-label={triggerLabel}
      >
        {typeof trigger === "string" ? (
          <span className={LABEL_CLASS} data-label={trigger}>
            {trigger}
          </span>
        ) : (
          trigger
        )}
      </BaseMenu.Trigger>
      <BaseMenu.Portal>
        <BaseMenu.Positioner className="z-float" side="bottom" align={align} sideOffset={GAP} collisionPadding={MARGIN}>
          <BaseMenu.Popup
            className={POPUP_CLASS}
            aria-label={label}
            data-chosen={choosing || undefined}
            finalFocus={() => {
              const item = chosen.current;
              if (!item) return true;
              chosen.current = null;
              triggerRef.current?.focus();
              item.onSelect();
              return false;
            }}
          >
            {sections.map((section, sectionIndex) => {
              const heading = section.label ? (
                <BaseMenu.GroupLabel className={LABEL_HEAD_CLASS}>{section.label}</BaseMenu.GroupLabel>
              ) : sectionIndex > 0 ? (
                <BaseMenu.Separator className="my-2 h-px bg-divider" />
              ) : null;
              const chosen = section.items.find((item) => item.selected);
              return section.items.some((item) => item.selected !== undefined) ? (
                <BaseMenu.RadioGroup
                  key={section.label ?? sectionIndex}
                  className="flex flex-col"
                  value={chosen?.label ?? null}
                >
                  {heading}
                  {section.items.map((item) => (
                    <BaseMenu.RadioItem
                      key={item.label}
                      value={item.label}
                      className={ITEM_CLASS}
                      disabled={item.disabled}
                      closeOnClick
                      onClick={choose(item)}
                    >
                      <span className="flex w-[18px] flex-none text-ink-2">
                        <BaseMenu.RadioItemIndicator className="flex">
                          <CheckIcon size={18} />
                        </BaseMenu.RadioItemIndicator>
                      </span>
                      <ItemText item={item} />
                    </BaseMenu.RadioItem>
                  ))}
                </BaseMenu.RadioGroup>
              ) : (
                <BaseMenu.Group key={section.label ?? sectionIndex} className="flex flex-col">
                  {heading}
                  {section.items.map((item) => (
                    <BaseMenu.Item
                      key={item.label}
                      className={ITEM_CLASS}
                      disabled={item.disabled}
                      onClick={choose(item)}
                    >
                      <ItemText item={item} />
                    </BaseMenu.Item>
                  ))}
                </BaseMenu.Group>
              );
            })}
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  );
}

function ItemText({ item }: { item: MenuItem }) {
  return (
    <>
      <span className="flex-1">{item.label}</span>
      {item.detail && <span className="ml-3 text-small text-muted">{item.detail}</span>}
    </>
  );
}
