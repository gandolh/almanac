export function foldSearchText(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}

export function eventSearchText(event: { title: string; location: string; notes: string }): string {
  return foldSearchText([event.title, event.location, event.notes].join("\n"));
}
