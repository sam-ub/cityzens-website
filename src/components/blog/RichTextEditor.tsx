'use client';

/**
 * The blog's "what you see is what you get" editor (Tiptap), with a toolbar
 * like a word processor. It edits a post's saved text through the converters
 * in src/lib/blog-doc.ts, so it only offers what that format holds:
 * paragraphs, one heading size, quotes, bulleted and numbered lists, photos
 * with captions, bold, italic and links. Photos pasted or dropped in are
 * uploaded to S3 and placed where they land.
 */
import {useEffect, useRef, useState, type ReactNode} from 'react';
import {EditorContent, NodeViewWrapper, ReactNodeViewRenderer, useEditor, useEditorState, type Editor, type NodeViewProps} from '@tiptap/react';
import type {EditorView} from '@tiptap/pm/view';
import StarterKit from '@tiptap/starter-kit';
import {Heading} from '@tiptap/extension-heading';
import {Image} from '@tiptap/extension-image';
import {Placeholder} from '@tiptap/extensions';
import {Bold, Heading2, ImagePlus, Italic, Link2, List, ListOrdered, Quote, Redo2, Smile, Trash2, Undo2, Unlink} from 'lucide-react';
import {cn} from '@/lib/utils';
import {displayImageSrc, safeHref} from '@/lib/blog';
import {bodyToDoc, docToBody} from '@/lib/blog-doc';
import {errorMessage, uploadBlogPhoto} from '@/lib/blog-store';
import {SymbolPicker} from './SymbolPicker';

// ---------------------------------------------------------------- photos in the text

function PhotoView({node, updateAttributes, deleteNode, selected}: NodeViewProps) {
  const src = typeof node.attrs.src === 'string' ? node.attrs.src : '';
  const caption = typeof node.attrs.alt === 'string' ? node.attrs.alt : '';
  return (
    <NodeViewWrapper as="figure" className="my-6" data-drag-handle>
      <div className={cn('group relative overflow-hidden rounded-2xl bg-cyan-50', selected && 'ring-2 ring-cyan ring-offset-2')}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={displayImageSrc(src)} alt={caption} draggable={false} className="block max-h-[460px] w-full object-cover" />
        <button
          type="button"
          onClick={deleteNode}
          aria-label="Remove this photo"
          className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#A52A1C] opacity-90 shadow hover:opacity-100"
        >
          <Trash2 size={13} aria-hidden /> Remove
        </button>
      </div>
      <input
        value={caption}
        // The saved format can't hold a "]" or a line break in a caption.
        onChange={(e) => updateAttributes({alt: e.target.value.replace(/[\]\n]/g, '')})}
        placeholder="Add a caption (optional)"
        aria-label="Photo caption"
        maxLength={200}
        className="mt-2 w-full rounded-lg border border-transparent bg-transparent px-1 py-1 text-sm text-navy/70 placeholder:text-navy/35 hover:border-navy/10 focus:border-cyan focus:outline-none"
      />
    </NodeViewWrapper>
  );
}

const Photo = Image.extend({
  addNodeView() {
    return ReactNodeViewRenderer(PhotoView);
  },
}).configure({inline: false, allowBase64: false});

/** The format has one heading size. Headings pasted from Word or Docs (h1 to h6) all become it, instead of plain text. */
const PostHeading = Heading.extend({
  parseHTML() {
    return [1, 2, 3, 4, 5, 6].map((level) => ({tag: `h${level}`, attrs: {level: 2}}));
  },
}).configure({levels: [2]});

/**
 * Tidies HTML pasted from Word, Docs or a web page: photos readers couldn't
 * load (file:, data:, blob:) are left out, and table cells keep a space
 * between them once the table is flattened to text.
 */
function tidyPastedHTML(html: string): string {
  return html
    .replace(/<img\b[^>]*\bsrc\s*=\s*["'](?!https:\/\/|\/(?!\/))[^"']*["'][^>]*>/gi, '')
    .replace(/<\/t[dh]>/gi, ' $&');
}

// ---------------------------------------------------------------- link panel

/** Adds the scheme people usually leave out: "who.int" is a web page, "name@hub.org" an email address. */
function normaliseHref(value: string): string {
  const href = value.trim();
  if (!href || /^(https?:\/\/|mailto:|\/)/i.test(href)) return href;
  if (/^[^\s/@]+@[^\s/@]+\.[^\s/@]+$/.test(href)) return `mailto:${href}`;
  return `https://${href}`;
}

function LinkPanel({editor, onClose}: {editor: Editor; onClose: () => void}) {
  const current = (editor.getAttributes('link').href as string | undefined) ?? '';
  const [value, setValue] = useState(current);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);

  const apply = () => {
    const href = normaliseHref(value);
    if (!href) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      onClose();
      return;
    }
    if (!safeHref(href)) {
      setError('Use a web address (https://…), an email address or a page on this site.');
      return;
    }
    if (editor.state.selection.empty && !editor.isActive('link')) {
      // Nothing selected: the address itself becomes the link text.
      editor.chain().focus().insertContent({type: 'text', text: value.trim(), marks: [{type: 'link', attrs: {href}}]}).insertContent(' ').run();
    } else {
      editor.chain().focus().extendMarkRange('link').setLink({href}).run();
    }
    onClose();
  };

  return (
    <div className="border-b border-navy/10 bg-white px-3 py-2.5">
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
      >
        <label htmlFor="post-link" className="text-xs font-semibold text-navy/70">
          Link to
        </label>
        <input
          id="post-link"
          ref={input}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              onClose();
              editor.commands.focus();
            }
          }}
          placeholder="https://… or an email address"
          className="h-9 min-w-0 flex-1 rounded-lg border-[1.5px] border-navy/15 px-3 text-sm text-navy placeholder:text-navy/40 focus:border-cyan focus:outline-none"
        />
        <button type="submit" className="h-9 rounded-full bg-navy px-4 text-xs font-semibold text-white hover:bg-navy-800">
          {current ? 'Update link' : 'Add link'}
        </button>
        {current ? (
          <button
            type="button"
            onClick={() => {
              editor.chain().focus().extendMarkRange('link').unsetLink().run();
              onClose();
            }}
            className="inline-flex h-9 items-center gap-1 rounded-full border-[1.5px] border-navy/15 px-3 text-xs font-semibold text-navy hover:border-navy/40"
          >
            <Unlink size={13} aria-hidden /> Remove link
          </button>
        ) : null}
        <button type="button" onClick={onClose} className="h-9 px-2 text-xs font-semibold text-navy/60 hover:text-navy">
          Cancel
        </button>
      </form>
      {error ? <p className="mt-1.5 text-xs text-[#A52A1C]">{error}</p> : null}
      {!current && editor.state.selection.empty ? <p className="mt-1.5 text-xs text-navy/50">Tip: select some words first to turn them into the link.</p> : null}
    </div>
  );
}

// ---------------------------------------------------------------- toolbar

function ToolButton({label, active, disabled, onClick, children, wide}: {label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode; wide?: boolean}) {
  return (
    <button
      type="button"
      // Keep the text selection: a toolbar click shouldn't move the cursor out of the post.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      disabled={disabled}
      aria-label={wide ? undefined : label}
      aria-pressed={active}
      title={label}
      className={cn(
        'inline-flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold transition-colors disabled:opacity-35',
        active ? 'bg-navy text-white' : 'text-navy hover:bg-white',
      )}
    >
      {children}
    </button>
  );
}

const Divider = () => <span aria-hidden className="mx-1 my-1.5 w-px self-stretch bg-navy/10" />;

// ---------------------------------------------------------------- the editor

export function RichTextEditor({
  initialBody,
  onChange,
  onPhotoButton,
  footer,
  placeholder = 'Tell the story of your walk. What did you see, hear and smell? What did the sensors say? What should change?',
}: {
  /** The post's saved text when the editor opens. Later changes come back through `onChange`. */
  initialBody: string;
  onChange: (body: string) => void;
  /** Opens the photo picker; call `insert` with the chosen photo's address. */
  onPhotoButton: (insert: (src: string) => void) => void;
  footer?: ReactNode;
  placeholder?: string;
}) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const [panel, setPanel] = useState<'link' | 'symbols' | null>(null);
  const [uploading, setUploading] = useState(0);
  const [photoError, setPhotoError] = useState('');

  /** Uploads photos pasted or dropped into the text and places them at `pos` (or the cursor). */
  const uploadInto = async (view: EditorView, files: File[], pos?: number) => {
    setPhotoError('');
    for (const file of files) {
      setUploading((n) => n + 1);
      try {
        const src = await uploadBlogPhoto(file);
        const node = view.state.schema.nodes.image.create({src, alt: ''});
        const at = Math.min(pos ?? view.state.selection.from, view.state.doc.content.size);
        view.dispatch(view.state.tr.replaceRangeWith(at, at, node));
      } catch (error) {
        setPhotoError(errorMessage(error, 'That photo couldn’t be uploaded. Try a JPG or PNG up to 10 MB.'));
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };
  const imageFiles = (list?: FileList | null) => Array.from(list ?? []).filter((file) => file.type.startsWith('image/'));

  const editor = useEditor({
    // Next renders this on the server first; the editor only exists in the browser.
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        strike: false,
        underline: false,
        // A line break inside a paragraph can't be saved; Enter starts a new paragraph.
        hardBreak: false,
        link: {
          openOnClick: false,
          autolink: true,
          defaultProtocol: 'https',
          isAllowedUri: (url, ctx) => ctx.defaultValidate(url) && (safeHref(url) || !/^[a-z][a-z0-9+.-]*:/i.test(url)),
        },
      }),
      PostHeading,
      Photo,
      Placeholder.configure({placeholder}),
    ],
    content: bodyToDoc(initialBody),
    editorProps: {
      attributes: {'aria-label': 'Your post', 'aria-multiline': 'true', role: 'textbox'},
      transformPastedHTML: tidyPastedHTML,
      handlePaste: (view, event) => {
        const files = imageFiles(event.clipboardData?.files);
        if (!files.length) return false;
        event.preventDefault();
        void uploadInto(view, files);
        return true;
      },
      handleDrop: (view, event, _slice, moved) => {
        if (moved) return false;
        const files = imageFiles(event.dataTransfer?.files);
        if (!files.length) return false;
        event.preventDefault();
        const pos = view.posAtCoords({left: event.clientX, top: event.clientY})?.pos;
        void uploadInto(view, files, pos);
        return true;
      },
    },
    onUpdate: ({editor: current}) => onChangeRef.current(docToBody(current.getJSON())),
  });

  // The toolbar's pressed/disabled states. `useEditorState` only refreshes its snapshot on an editor
  // transaction, and its snapshot still says `editor: null` until the first one, so fall back to the
  // editor from `useEditor`. Waiting for the snapshot instead would leave the writing area unmounted
  // forever: no writing area, no transaction.
  const state = useEditorState({
    editor,
    selector: (snapshot) => {
      const current = snapshot.editor ?? editor;
      if (!current) return null;
      return {
        bold: current.isActive('bold'),
        italic: current.isActive('italic'),
        heading: current.isActive('heading', {level: 2}),
        quote: current.isActive('blockquote'),
        bullets: current.isActive('bulletList'),
        numbers: current.isActive('orderedList'),
        link: current.isActive('link'),
        canUndo: current.can().undo(),
        canRedo: current.can().redo(),
      };
    },
  });

  // Only while the editor is being created in the browser (a moment after the page loads).
  if (!editor) {
    return <div className="h-[520px] animate-pulse rounded-2xl border-[1.5px] border-navy/15 bg-[#FAFBFD]" aria-busy="true" aria-label="Loading the editor" />;
  }
  const tools = state ?? {bold: false, italic: false, heading: false, quote: false, bullets: false, numbers: false, link: false, canUndo: false, canRedo: false};

  const chain = () => editor.chain().focus();

  return (
    <div className="blog-editor overflow-hidden rounded-2xl border-[1.5px] border-navy/15 bg-white focus-within:border-cyan">
      <div className="flex flex-wrap items-center gap-0.5 border-b border-navy/10 bg-[#F5F7FA] p-1.5" role="toolbar" aria-label="Formatting">
        <ToolButton label="Undo (Ctrl+Z)" disabled={!tools.canUndo} onClick={() => chain().undo().run()}>
          <Undo2 size={16} aria-hidden />
        </ToolButton>
        <ToolButton label="Redo (Ctrl+Y)" disabled={!tools.canRedo} onClick={() => chain().redo().run()}>
          <Redo2 size={16} aria-hidden />
        </ToolButton>
        <Divider />
        <ToolButton label="Bold (Ctrl+B)" active={tools.bold} onClick={() => chain().toggleBold().run()}>
          <Bold size={16} aria-hidden />
        </ToolButton>
        <ToolButton label="Italic (Ctrl+I)" active={tools.italic} onClick={() => chain().toggleItalic().run()}>
          <Italic size={16} aria-hidden />
        </ToolButton>
        <ToolButton label="Heading" active={tools.heading} onClick={() => chain().toggleHeading({level: 2}).run()}>
          <Heading2 size={17} aria-hidden />
        </ToolButton>
        <ToolButton label="Quote" active={tools.quote} onClick={() => chain().toggleBlockquote().run()}>
          <Quote size={16} aria-hidden />
        </ToolButton>
        <Divider />
        <ToolButton label="Bulleted list" active={tools.bullets} onClick={() => chain().toggleBulletList().run()}>
          <List size={17} aria-hidden />
        </ToolButton>
        <ToolButton label="Numbered list" active={tools.numbers} onClick={() => chain().toggleOrderedList().run()}>
          <ListOrdered size={17} aria-hidden />
        </ToolButton>
        <Divider />
        <ToolButton label="Link" active={tools.link || panel === 'link'} onClick={() => setPanel(panel === 'link' ? null : 'link')}>
          <Link2 size={16} aria-hidden />
        </ToolButton>
        <ToolButton label="Emoji and symbols" wide active={panel === 'symbols'} onClick={() => setPanel(panel === 'symbols' ? null : 'symbols')}>
          <Smile size={16} aria-hidden /> <span className="hidden sm:inline">Emoji</span>
        </ToolButton>
        <ToolButton label="Add a photo" wide onClick={() => onPhotoButton((src) => chain().insertContent({type: 'image', attrs: {src, alt: ''}}).run())}>
          <ImagePlus size={16} aria-hidden /> Photo
        </ToolButton>
      </div>

      {panel === 'link' ? <LinkPanel editor={editor} onClose={() => setPanel(null)} /> : null}
      {panel === 'symbols' ? (
        <SymbolPicker
          id="post-symbols"
          onPick={(text) => chain().insertContent(text).run()}
          onClose={() => {
            setPanel(null);
            editor.commands.focus();
          }}
        />
      ) : null}

      {uploading || photoError ? (
        <p role="status" className={cn('border-b border-navy/10 px-4 py-2 text-xs', photoError ? 'bg-[#FDE8E5] text-[#A52A1C]' : 'bg-cyan-50 text-cyan-800')}>
          {photoError || `Uploading ${uploading === 1 ? 'your photo' : `${uploading} photos`}…`}
        </p>
      ) : null}

      <EditorContent editor={editor} />

      {footer ? <div className="flex flex-wrap justify-between gap-2 border-t border-navy/10 px-4 py-2 text-xs text-navy/50">{footer}</div> : null}
    </div>
  );
}
