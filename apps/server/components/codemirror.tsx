"use client";

import { Annotation, EditorState, Transaction } from "@codemirror/state";
import { EditorView, drawSelection, keymap } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { markdown, markdownKeymap, markdownLanguage } from "@codemirror/lang-markdown";
import { indentUnit } from "@codemirror/language";
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { languages } from "@/vendor/obsidita/editorLanguages";
import { HighlightSyntax, livePreview, notePath } from "@/vendor/obsidita/livePreview";
import { autoPair } from "@/vendor/obsidita/autoPair";
import { wikilinkCompletion } from "@/vendor/obsidita/wikilinkComplete";

export type CodeMirrorHandle = { value: () => string };
const externalChange = Annotation.define<boolean>();

export const CodeMirrorEditor = forwardRef<CodeMirrorHandle, { content: string; path: string; onChange: (content: string) => void }>(function CodeMirrorEditor({ content, path, onChange }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const currentPath = useRef(path);
  const onChangeRef = useRef(onChange);
  currentPath.current = path;
  onChangeRef.current = onChange;

  useImperativeHandle(ref, () => ({ value: () => view.current?.state.doc.toString() ?? content }), [content]);

  useEffect(() => {
    if (!host.current) return;
    const editor = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: content,
        extensions: [
          notePath.of(() => currentPath.current),
          history(), drawSelection(), EditorView.lineWrapping,
          EditorView.contentAttributes.of({ spellcheck: "true" }),
          markdown({ base: markdownLanguage, codeLanguages: languages, extensions: [HighlightSyntax] }),
          livePreview, autoPair(true, true), wikilinkCompletion,
          indentUnit.of("\t"), EditorState.tabSize.of(4),
          keymap.of([...markdownKeymap, ...defaultKeymap, ...historyKeymap, indentWithTab]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged && !update.transactions.some((transaction) => transaction.annotation(externalChange))) onChangeRef.current(update.state.doc.toString());
          }),
        ],
      }),
    });
    view.current = editor;
    return () => { editor.destroy(); view.current = null; };
  }, []);

  useEffect(() => {
    const editor = view.current;
    if (!editor) return;
    const current = editor.state.doc.toString();
    if (current === content) return;
    let from = 0;
    while (from < current.length && from < content.length && current[from] === content[from]) from++;
    let end = 0;
    while (end < current.length - from && end < content.length - from && current[current.length - 1 - end] === content[content.length - 1 - end]) end++;
    editor.dispatch({ changes: { from, to: current.length - end, insert: content.slice(from, content.length - end) }, annotations: [externalChange.of(true), Transaction.addToHistory.of(false)] });
  }, [content]);

  return <div className="editor-cm h-full min-h-0 overflow-auto" ref={host} />;
});
