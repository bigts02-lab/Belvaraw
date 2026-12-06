import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Inbox,
  Mail,
  MailOpen,
  Reply,
  Search,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { AdminEmailRecord, AdminMailCategory, AdminMailFolder } from '../types';
import { TwoStepDeleteModal } from './TwoStepDeleteModal';

type FolderFilter = 'all' | AdminMailFolder;

const CATEGORY_LABELS: Record<AdminMailCategory, string> = {
  daily_branded_preview: 'Daily Branded Preview',
  daily_reminder: 'Auth Reminder',
  daily_broadcast: 'User Broadcast',
  transaction: 'Transaction',
  cart_added: 'Bag Activity Alert',
  cart_discount: 'Cart Discount Alert',
  activity: 'Store Activity',
  low_stock: 'Low Stock',
  inbound_inquiry: 'Customer Inquiry',
  admin_reply: 'Admin Reply',
  test: 'Test Mail',
};

export function AdminMailArchivePanel() {
  const {
    emailRecords,
    markEmailRecordRead,
    deleteEmailRecord,
    sendAdminReplyEmail,
  } = useStore();

  const [folder, setFolder] = useState<FolderFilter>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(emailRecords[0]?.id ?? '');
  const [viewMode, setViewMode] = useState<'html' | 'text'>('html');
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [replyNotice, setReplyNotice] = useState('');
  const [pendingDeleteRecord, setPendingDeleteRecord] = useState<AdminEmailRecord | null>(null);

  const counts = useMemo(() => {
    const sentToAdmin = emailRecords.filter((r) => r.folder === 'sent_to_admin').length;
    const sentToUsers = emailRecords.filter((r) => r.folder === 'sent_to_users').length;
    const received = emailRecords.filter((r) => r.folder === 'received_admin').length;
    const unreadReceived = emailRecords.filter(
      (r) => r.folder === 'received_admin' && r.status === 'unread'
    ).length;
    return {
      all: emailRecords.length,
      sent_to_admin: sentToAdmin,
      sent_to_users: sentToUsers,
      received_admin: received,
      unreadReceived,
    };
  }, [emailRecords]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return emailRecords.filter((rec) => {
      if (folder !== 'all' && rec.folder !== folder) return false;
      if (!q) return true;
      return (
        rec.subject.toLowerCase().includes(q) ||
        rec.fromEmail.toLowerCase().includes(q) ||
        (rec.fromName || '').toLowerCase().includes(q) ||
        rec.toEmail.toLowerCase().includes(q) ||
        rec.textBody.toLowerCase().includes(q)
      );
    });
  }, [emailRecords, folder, search]);

  const selectedRecord: AdminEmailRecord | null =
    filteredRecords.find((r) => r.id === selectedId) ?? filteredRecords[0] ?? null;

  const handleSelectRecord = (rec: AdminEmailRecord) => {
    setSelectedId(rec.id);
    setReplyOpen(false);
    setReplyNotice('');
    setReplyText('');
    setViewMode(rec.htmlBody ? 'html' : 'text');
    if (rec.status === 'unread') {
      void markEmailRecordRead(rec.id);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecord || !replyText.trim()) return;
    setSendingReply(true);
    setReplyNotice('');
    const result = await sendAdminReplyEmail({
      toEmail: selectedRecord.fromEmail,
      subject: selectedRecord.subject.startsWith('Re:')
        ? selectedRecord.subject
        : `Re: ${selectedRecord.subject}`,
      textBody: replyText.trim(),
    });
    setSendingReply(false);
    if (result.ok) {
      setReplyText('');
      setReplyOpen(false);
      setReplyNotice(`Reply saved & dispatched to ${selectedRecord.fromEmail}.`);
    } else {
      setReplyNotice(result.error || 'Could not send reply.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Workspace Section Selector Bar */}
      <div className="bg-white border border-[#E2E8F0] px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Mail archive folders"
          className="flex flex-wrap items-center gap-1.5"
        >
          {(
            [
              { key: 'all', label: `All Mail (${counts.all})`, icon: Mail },
              { key: 'sent_to_admin', label: `Sent to Admin (${counts.sent_to_admin})`, icon: Send },
              { key: 'received_admin', label: `Received Inbox (${counts.received_admin})`, icon: Inbox },
              { key: 'sent_to_users', label: `Sent to Users (${counts.sent_to_users})`, icon: Users },
            ] as const
          ).map((tab) => {
            const active = folder === tab.key;
            const Icon = tab.icon;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFolder(tab.key)}
                className={`h-9 px-3.5 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors inline-flex items-center gap-1.5 cursor-pointer border ${
                  active
                    ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                    : 'bg-[#F8FAFC] text-[#334155] border-[#E2E8F0] hover:border-[#0A0A0A] hover:text-[#0A0A0A]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>
        <div className="text-xs font-mono text-[#475569] tabular-nums">
          {counts.unreadReceived > 0 ? (
            <span className="font-semibold text-[#1D4ED8]">
              {counts.unreadReceived} unread inbound message{counts.unreadReceived === 1 ? '' : 's'}
            </span>
          ) : (
            <span>{counts.all} saved archive records</span>
          )}
        </div>
      </div>

      {/* Main Split Mailbox: Left List + Right Rich Inspector */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 5 Columns: Searchable Mail List */}
        <div className="xl:col-span-5 bg-white border border-[#E2E8F0]">
          <div className="p-4 border-b border-[#E2E8F0]">
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search subject, sender, or email..."
                aria-label="Search saved emails"
                className="w-full h-10 pl-9 pr-3 border border-[#CBD5E1] text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>

          {filteredRecords.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#64748B]">
              No emails saved in this folder match your search.
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0] max-h-[680px] overflow-y-auto">
              {filteredRecords.map((rec) => {
                const isSelected = selectedRecord?.id === rec.id;
                const isUnread = rec.status === 'unread';
                return (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => handleSelectRecord(rec)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#EFF6FF] border-l-4 border-l-[#1D4ED8]' : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8]">
                        {rec.direction === 'received' ? (
                          <Inbox className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Send className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        {CATEGORY_LABELS[rec.category]}
                        {rec.editionNumber ? ` · #${rec.editionNumber}/3` : ''}
                      </span>
                      <span className="text-[11px] font-mono text-[#64748B] shrink-0">
                        {new Date(rec.createdAt).toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric',
                        })}{' '}
                        {new Date(rec.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    <p
                      className={`text-sm mt-1.5 line-clamp-2 ${
                        isUnread ? 'font-bold text-[#0A0A0A]' : 'font-medium text-[#1E293B]'
                      }`}
                    >
                      {isUnread && (
                        <span
                          aria-label="Unread"
                          className="inline-block w-2 h-2 bg-[#1D4ED8] rounded-full mr-1.5 align-middle"
                        />
                      )}
                      {rec.subject}
                    </p>

                    <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-[#64748B]">
                      <span className="truncate font-mono">
                        {rec.direction === 'received'
                          ? `From: ${rec.fromName ? `${rec.fromName} <${rec.fromEmail}>` : rec.fromEmail}`
                          : `To: ${rec.toEmail}`}
                      </span>
                      <span className="shrink-0 text-[11px] font-medium capitalize text-[#475569]">
                        {rec.status}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right 7 Columns: Full Email Content Viewer & Quick Reply */}
        <div className="xl:col-span-7 bg-white border border-[#E2E8F0]">
          {selectedRecord ? (
            <div>
              <div className="p-5 border-b border-[#E2E8F0] space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#1D4ED8] mb-1">
                      <span>{CATEGORY_LABELS[selectedRecord.category]}</span>
                      <span>·</span>
                      <span className="capitalize">
                        {selectedRecord.folder.replace(/_/g, ' ')}
                      </span>
                      {selectedRecord.editionNumber && (
                        <>
                          <span>·</span>
                          <span>Edition {selectedRecord.editionNumber}/3</span>
                        </>
                      )}
                    </div>
                    <h2 className="font-display text-lg font-bold text-[#0A0A0A]">
                      {selectedRecord.subject}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {selectedRecord.direction === 'received' && (
                      <button
                        type="button"
                        onClick={() => setReplyOpen((v) => !v)}
                        className="h-9 px-3.5 bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Reply className="w-3.5 h-3.5" aria-hidden="true" />
                        Reply
                      </button>
                    )}
                    {selectedRecord.status === 'unread' && (
                      <button
                        type="button"
                        onClick={() => markEmailRecordRead(selectedRecord.id)}
                        className="h-9 px-3 border border-[#CBD5E1] text-xs font-medium text-[#0A0A0A] hover:border-[#1D4ED8] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <MailOpen className="w-3.5 h-3.5" aria-hidden="true" />
                        Mark Read
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPendingDeleteRecord(selectedRecord)}
                      aria-label="Delete saved email record"
                      className="h-9 px-3 border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Delete
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-[#F8FAFC] border border-[#E2E8F0] p-3">
                  <p className="text-[#475569]">
                    <strong className="text-[#0A0A0A]">From:</strong>{' '}
                    <span className="font-mono">
                      {selectedRecord.fromName
                        ? `${selectedRecord.fromName} <${selectedRecord.fromEmail}>`
                        : selectedRecord.fromEmail}
                    </span>
                  </p>
                  <p className="text-[#475569]">
                    <strong className="text-[#0A0A0A]">To:</strong>{' '}
                    <span className="font-mono">{selectedRecord.toEmail}</span>
                  </p>
                  <p className="text-[#475569]">
                    <strong className="text-[#0A0A0A]">Saved At:</strong>{' '}
                    {new Date(selectedRecord.createdAt).toLocaleString()}
                  </p>
                  <p className="text-[#475569]">
                    <strong className="text-[#0A0A0A]">Delivery:</strong>{' '}
                    <span className="capitalize">
                      {selectedRecord.deliveryMode.replace('_', ' ')} ({selectedRecord.status})
                    </span>
                  </p>
                </div>

                {replyNotice && (
                  <div className="p-3 bg-[#EFF6FF] border border-[#93C5FD] text-xs font-medium text-[#1E3A8A] flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                    <span>{replyNotice}</span>
                  </div>
                )}

                {replyOpen && selectedRecord.direction === 'received' && (
                  <form
                    onSubmit={handleSendReply}
                    className="p-4 bg-[#F8FAFC] border border-[#CBD5E1] space-y-3"
                  >
                    <label
                      htmlFor="admin-mail-reply-body"
                      className="block text-xs font-semibold text-[#0A0A0A]"
                    >
                      Reply to {selectedRecord.fromEmail}
                    </label>
                    <textarea
                      id="admin-mail-reply-body"
                      rows={4}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Write your studio reply here — your live store address, phone, and email are automatically appended..."
                      className="w-full p-3 border border-[#CBD5E1] bg-white text-sm text-[#0A0A0A] focus:outline-none focus:border-[#1D4ED8]"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setReplyOpen(false)}
                        className="h-9 px-3.5 border border-[#CBD5E1] bg-white text-xs font-medium text-[#334155] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={sendingReply || !replyText.trim()}
                        className="h-9 px-4 bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] disabled:opacity-50 cursor-pointer"
                      >
                        {sendingReply ? 'Sending Reply...' : 'Send & Save Reply'}
                      </button>
                    </div>
                  </form>
                )}

                {selectedRecord.htmlBody && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setViewMode('html')}
                      className={`px-3 py-1.5 text-xs font-semibold border cursor-pointer ${
                        viewMode === 'html'
                          ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                          : 'bg-white text-[#334155] border-[#CBD5E1]'
                      }`}
                    >
                      Rich HTML View
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('text')}
                      className={`px-3 py-1.5 text-xs font-semibold border cursor-pointer ${
                        viewMode === 'text'
                          ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                          : 'bg-white text-[#334155] border-[#CBD5E1]'
                      }`}
                    >
                      Plain Text
                    </button>
                  </div>
                )}
              </div>

              <div className="p-5">
                {selectedRecord.htmlBody && viewMode === 'html' ? (
                  <div className="border border-[#CBD5E1] bg-[#F1F5F9]">
                    <iframe
                      title={`Saved email preview: ${selectedRecord.subject}`}
                      srcDoc={selectedRecord.htmlBody}
                      sandbox=""
                      className="w-full h-[580px] bg-white block"
                    />
                  </div>
                ) : (
                  <pre className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-mono text-[#0A0A0A] whitespace-pre-wrap leading-relaxed max-h-[560px] overflow-y-auto">
                    {selectedRecord.textBody}
                  </pre>
                )}
              </div>
            </div>
          ) : (
            <div className="p-16 text-center text-sm text-[#64748B]">
              Select any sent or received email on the left to inspect its full content.
            </div>
          )}
        </div>
      </section>

      <TwoStepDeleteModal
        open={pendingDeleteRecord !== null}
        itemLabel={
          pendingDeleteRecord
            ? `saved email "${pendingDeleteRecord.subject}"`
            : 'this saved email record'
        }
        stepOneHeadline="Are you sure you want to permanently delete this saved email record?"
        stepOneDescription="This will permanently remove the email from your Admin Mail Archive and cloud database. You will be asked for a final typed verification word on the next step."
        confirmButtonLabel="Permanently Delete Email"
        busyButtonLabel="Deleting Email..."
        onCancel={() => setPendingDeleteRecord(null)}
        onConfirmDelete={async () => {
          if (!pendingDeleteRecord) return;
          await deleteEmailRecord(pendingDeleteRecord.id);
          setPendingDeleteRecord(null);
        }}
      />
    </div>
  );
}
