"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useRole } from "@/context/RoleContext";
import {
  deleteBillable,
  saveBillable,
  saveCollectionReceipt,
  updateCollectionReceipt,
  updateDisbursement,
  saveDisbursement,
  updateBillable,
} from "@/lib/actions/bookkeeping";
import { deleteExpense, saveExpense, updateExpense } from "@/lib/actions/expense";
import {
  defaultBillableFilters,
  filterBillables,
  hasActiveBillableFilters,
  type BillableFilters,
} from "@/lib/billableFilters";
import {
  defaultExpenseFilters,
  filterExpenses,
  hasActiveExpenseFilters,
  type ExpenseFilters,
} from "@/lib/expenseFilters";
import {
  BOOKKEEPING_LEDGER_LABELS,
  BOOKKEEPING_LEDGERS,
  type BillableUi,
  billableAmountDue,
  type BillableWriteInput,
  type BookkeepingLedger,
  type CollectionReceiptUi,
  type CollectionReceiptWriteInput,
  type DisbursementUi,
  type DisbursementWriteInput,
} from "@/lib/bookkeeping";
import type { Client } from "@/lib/clients";
import type { Supplier } from "@/lib/suppliers";
import { exportBillablesToCsv } from "@/lib/exportBillables";
import { exportCollectionReceiptsToXlsx } from "@/lib/exportCollectionReceipts";
import { exportExpensesToCsv } from "@/lib/exportExpenses";
import {
  type ExpenseUi,
  type ExpenseWriteInput,
} from "@/lib/expenses";
import { formatCurrency, type Employee } from "@/lib/mockData";
import type { Truck } from "@/lib/trucks";
import BillableFiltersBar from "@/components/admin/BillableFiltersBar";
import ClientBillableSummary from "@/components/admin/ClientBillableSummary";
import ExpenseFiltersBar from "@/components/admin/ExpenseFiltersBar";
import BillableRowActions from "@/components/admin/BillableRowActions";
import DeleteBillableModal from "@/components/admin/DeleteBillableModal";
import DeleteExpenseModal from "@/components/admin/DeleteExpenseModal";
import LogBillableModal from "@/components/admin/LogBillableModal";
import LogCollectionReceiptModal from "@/components/admin/LogCollectionReceiptModal";
import LogDisbursementModal from "@/components/admin/LogDisbursementModal";
import LogExpenseModal from "@/components/admin/LogExpenseModal";
import EmptyState from "@/components/ui/EmptyState";
import PageHeader from "@/components/ui/PageHeader";

interface AdminBookkeepingProps {
  initialLedger: BookkeepingLedger;
  initialBillables: BillableUi[];
  initialExpenses: ExpenseUi[];
  initialDisbursements: DisbursementUi[];
  initialCollectionReceipts: CollectionReceiptUi[];
  employees: Employee[];
  trucks: Truck[];
  clients: Client[];
  suppliers: Supplier[];
}

const LOG_BUTTONS: { ledger: BookkeepingLedger; label: string }[] = [
  { ledger: "billables", label: "Billables" },
  { ledger: "collection-receipt", label: "Collection receipt" },
  { ledger: "expenses", label: "Expenses" },
  { ledger: "disbursement", label: "Disbursement" },
];

/** First ledger of the money-out pair; a divider goes before it. */
const SECOND_GROUP_START: BookkeepingLedger = "expenses";

function GroupDivider({ className = "" }: { className?: string }) {
  return <span aria-hidden="true" className={`w-px self-stretch bg-slate-300 ${className}`} />;
}

export default function AdminBookkeeping({
  initialLedger,
  initialBillables,
  initialExpenses,
  initialDisbursements,
  initialCollectionReceipts,
  employees,
  trucks,
  clients: initialClients,
  suppliers,
}: AdminBookkeepingProps) {
  // Grows when "Others" adds a one-off client, so it can be picked again.
  const [clients, setClients] = useState(initialClients);
  const addCreatedClient = (created: Client | null) => {
    if (!created) return;
    setClients((list) =>
      list.some((c) => c.id === created.id)
        ? list
        : [...list, created].sort((a, b) => a.name.localeCompare(b.name))
    );
  };
  const { role } = useRole();
  const router = useRouter();
  const pathname = usePathname();
  const [ledger, setLedger] = useState<BookkeepingLedger>(initialLedger);
  const [openForm, setOpenForm] = useState<BookkeepingLedger | null>(null);
  const [editingBillable, setEditingBillable] = useState<BillableUi | null>(
    null
  );
  const [editingExpense, setEditingExpense] = useState<ExpenseUi | null>(null);
  const [editingDisbursement, setEditingDisbursement] = useState<DisbursementUi | null>(null);
  const [editingReceipt, setEditingReceipt] = useState<CollectionReceiptUi | null>(null);
  const [orSearch, setOrSearch] = useState("");
  const [deletingBillable, setDeletingBillable] = useState<BillableUi | null>(
    null
  );
  const [deletingExpense, setDeletingExpense] = useState<ExpenseUi | null>(
    null
  );
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [billables, setBillables] = useState(initialBillables);
  const [expenses, setExpenses] = useState(initialExpenses);
  const [disbursements, setDisbursements] = useState(initialDisbursements);
  const [collectionReceipts, setCollectionReceipts] = useState(
    initialCollectionReceipts
  );
  const [billableFilters, setBillableFilters] = useState<BillableFilters>(
    defaultBillableFilters
  );
  const [expenseFilters, setExpenseFilters] = useState<ExpenseFilters>(
    defaultExpenseFilters
  );

  const filteredBillables = useMemo(
    () => filterBillables(billables, billableFilters),
    [billables, billableFilters]
  );

  const filteredExpenses = useMemo(
    () => filterExpenses(expenses, expenseFilters),
    [expenses, expenseFilters]
  );

  // OR number search; ignores case, spaces and leading zeros ("102" finds "0102").
  const filteredCollectionReceipts = useMemo(() => {
    const normalize = (value: string) => value.toLowerCase().replace(/\s+/g, "").replace(/^0+/, "");
    const query = normalize(orSearch);
    if (!query) return collectionReceipts;
    return collectionReceipts.filter((row) => normalize(row.orNumber).includes(query));
  }, [collectionReceipts, orSearch]);

  useEffect(() => {
    setBillables(initialBillables);
  }, [initialBillables]);

  useEffect(() => {
    setExpenses(initialExpenses);
  }, [initialExpenses]);

  useEffect(() => {
    setDisbursements(initialDisbursements);
  }, [initialDisbursements]);

  useEffect(() => {
    setCollectionReceipts(initialCollectionReceipts);
  }, [initialCollectionReceipts]);

  const rowCount = useMemo(() => {
    if (ledger === "billables") return filteredBillables.length;
    if (ledger === "expenses") return filteredExpenses.length;
    if (ledger === "disbursement") return disbursements.length;
    return filteredCollectionReceipts.length;
  }, [
    filteredCollectionReceipts,
    disbursements,
    filteredExpenses,
    filteredBillables,
    ledger,
  ]);

  const total = useMemo(() => {
    if (ledger === "billables") {
      return filteredBillables.reduce((sum, row) => sum + row.totalTax, 0);
    }
    if (ledger === "expenses") {
      return filteredExpenses.reduce((sum, row) => sum + row.amount, 0);
    }
    if (ledger === "disbursement") {
      return disbursements.reduce((sum, row) => sum + row.amount, 0);
    }
    return filteredCollectionReceipts.reduce(
      (sum, row) => sum + row.collectionAmount,
      0
    );
  }, [filteredCollectionReceipts, disbursements, filteredExpenses, filteredBillables, ledger]);

  const totalBillables = useMemo(
    () => billables.reduce((sum, row) => sum + row.totalInvoiceAmt, 0),
    [billables]
  );

  const collectedBillableIds = useMemo(
    () =>
      new Set(
        collectionReceipts.flatMap((receipt) =>
          receipt.items.flatMap((item) => (item.billableId ? [item.billableId] : []))
        )
      ),
    [collectionReceipts]
  );

  const totalCollections = useMemo(
    () =>
      collectionReceipts.reduce((sum, row) => sum + row.collectionAmount, 0),
    [collectionReceipts]
  );

  const remainingBillables = totalBillables - totalCollections;


  if (role !== "admin") {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center text-amber-800">
        Admin access required. Switch to Admin view using the role toggle.
      </div>
    );
  }

  const selectLedger = (next: BookkeepingLedger) => {
    setLedger(next);
    const params = new URLSearchParams();
    if (next !== "billables") params.set("ledger", next);
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const openLogForm = (next: BookkeepingLedger) => {
    setSaveError(null);
    setEditingBillable(null);
    setEditingExpense(null);
    setEditingDisbursement(null);
    setEditingReceipt(null);
    selectLedger(next);
    setOpenForm(next);
  };

  const openEditDisbursement = (disbursement: DisbursementUi) => {
    setSaveError(null);
    selectLedger("disbursement");
    setEditingDisbursement(disbursement);
    setOpenForm("disbursement");
  };

  const openEditReceipt = (receipt: CollectionReceiptUi) => {
    setSaveError(null);
    selectLedger("collection-receipt");
    setEditingReceipt(receipt);
    setOpenForm("collection-receipt");
  };

  const openEditBillable = (billable: BillableUi) => {
    setSaveError(null);
    setLedger("billables");
    setEditingBillable(billable);
    setOpenForm("billables");
  };

  const openEditExpense = (expense: ExpenseUi) => {
    setSaveError(null);
    selectLedger("expenses");
    setEditingExpense(expense);
    setOpenForm("expenses");
  };

  const closeForm = () => {
    if (isSaving) return;
    setOpenForm(null);
    setEditingBillable(null);
    setEditingExpense(null);
    setEditingDisbursement(null);
    setEditingReceipt(null);
    setSaveError(null);
  };

  const handleSaveBillable = async (input: BillableWriteInput) => {
    setIsSaving(true);
    setSaveError(null);
    const result = editingBillable
      ? await updateBillable(editingBillable.id, input)
      : await saveBillable(input);
    setIsSaving(false);

    if (!result.success) {
      setSaveError(result.error);
      return;
    }

    addCreatedClient(result.createdClient);
    setBillables((current) => {
      if (editingBillable) {
        return current.map((row) =>
          row.id === editingBillable.id ? result.billable : row
        );
      }
      return [result.billable, ...current];
    });
    setOpenForm(null);
    setEditingBillable(null);
  };

  const handleDeleteBillable = async (id: string) => {
    setIsDeleting(true);
    setDeleteError(null);
    const result = await deleteBillable(id);
    setIsDeleting(false);

    if (!result.success) {
      setDeleteError(result.error);
      return;
    }

    setBillables((current) => current.filter((row) => row.id !== id));
    setDeletingBillable(null);
  };

  const handleSaveExpense = async (input: ExpenseWriteInput) => {
    setIsSaving(true);
    setSaveError(null);
    const result = editingExpense
      ? await updateExpense(editingExpense.id, input)
      : await saveExpense(input);
    setIsSaving(false);

    if (!result.success) {
      setSaveError(result.error);
      return;
    }

    setExpenses((current) => {
      if (editingExpense) {
        return current.map((row) =>
          row.id === editingExpense.id ? result.expense : row
        );
      }
      return [result.expense, ...current];
    });
    setOpenForm(null);
    setEditingExpense(null);
  };

  const handleDeleteExpense = async (id: string) => {
    setIsDeleting(true);
    setDeleteError(null);
    const result = await deleteExpense(id);
    setIsDeleting(false);

    if (!result.success) {
      setDeleteError(result.error);
      return;
    }

    setExpenses((current) => current.filter((row) => row.id !== id));
    setDeletingExpense(null);
  };

  const handleSaveDisbursement = async (input: DisbursementWriteInput) => {
    setIsSaving(true);
    setSaveError(null);
    const result = editingDisbursement
      ? await updateDisbursement(editingDisbursement.id, input)
      : await saveDisbursement(input);
    setIsSaving(false);

    if (!result.success) {
      setSaveError(result.error);
      return;
    }

    setDisbursements((current) =>
      editingDisbursement
        ? current.map((row) => (row.id === editingDisbursement.id ? result.disbursement : row))
        : [result.disbursement, ...current]
    );
    setOpenForm(null);
    setEditingDisbursement(null);
  };

  const handleSaveCollectionReceipt = async (
    input: CollectionReceiptWriteInput
  ) => {
    setIsSaving(true);
    setSaveError(null);
    const result = editingReceipt
      ? await updateCollectionReceipt(editingReceipt.id, input)
      : await saveCollectionReceipt(input);
    setIsSaving(false);

    if (!result.success) {
      setSaveError(result.error);
      return;
    }

    addCreatedClient(result.createdClient);
    setCollectionReceipts((current) =>
      editingReceipt
        ? current.map((row) => (row.id === editingReceipt.id ? result.receipt : row))
        : [result.receipt, ...current]
    );
    setOpenForm(null);
    setEditingReceipt(null);
  };

  return (
    <div>
      <PageHeader
        title="Bookkeeping"
        description="Log billables, expenses, disbursements, and collection receipts from one place."
        actions={
          <>
            {LOG_BUTTONS.map((button) => (
              <Fragment key={button.ledger}>
                {button.ledger === SECOND_GROUP_START && <GroupDivider className="mx-1" />}
                <button
                  type="button"
                  onClick={() => openLogForm(button.ledger)}
                  className="rounded-lg bg-brand-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                >
                  {button.label}
                </button>
              </Fragment>
            ))}
            <Link
              href="/admin/bookkeeping/directory"
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
            >
              Clients &amp; suppliers
            </Link>
          </>
        }
      />

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="card-surface rounded-2xl p-5">
          {ledger === "billables" ? (
            <DashboardStat
              label="Total tax"
              value={formatCurrency(total)}
            />
          ) : (
            <DashboardStat
              label={`Rows in ${BOOKKEEPING_LEDGER_LABELS[ledger].toLowerCase()}`}
              value={String(rowCount)}
            />
          )}
        </div>
        <div className="card-surface rounded-2xl p-5">
          {ledger === "billables" ? (
            <div className="grid grid-cols-2 gap-4">
              <DashboardStat
                compact
                label="Total billables"
                value={formatCurrency(totalBillables)}
              />
              <DashboardStat
                compact
                label="After collections"
                value={formatCurrency(remainingBillables)}
                hint={`${formatCurrency(totalBillables)} − ${formatCurrency(totalCollections)} collections`}
              />
            </div>
          ) : (
            <DashboardStat
              label={
                ledger === "collection-receipt"
                  ? "Total collection amount"
                  : "Total in view"
              }
              value={formatCurrency(total)}
            />
          )}
        </div>
      </div>

      {ledger === "billables" && (
        <ClientBillableSummary
          billables={billables}
          receipts={collectionReceipts}
          clients={clients}
        />
      )}

      <section className="card-surface overflow-hidden rounded-2xl">
        <div className="flex flex-col gap-4 border-b border-slate-100 px-6 py-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {BOOKKEEPING_LEDGER_LABELS[ledger]}
              </h2>
              <p className="text-sm text-slate-500">
                {ledger === "billables"
                  ? `${filteredBillables.length} of ${billables.length} billables`
                  : ledger === "expenses"
                    ? `${filteredExpenses.length} of ${expenses.length} expenses`
                    : ledger === "collection-receipt"
                      ? orSearch.trim()
                        ? `${filteredCollectionReceipts.length} of ${collectionReceipts.length} collection receipts`
                        : `${collectionReceipts.length} collection receipt${
                            collectionReceipts.length === 1 ? "" : "s"
                          }`
                      : "Switch the table to review another ledger."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {ledger === "billables" && (
                <button
                  type="button"
                  onClick={() => exportBillablesToCsv(filteredBillables)}
                  disabled={filteredBillables.length === 0}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Export CSV
                </button>
              )}
              {ledger === "expenses" && (
                <button
                  type="button"
                  onClick={() => exportExpensesToCsv(filteredExpenses)}
                  disabled={filteredExpenses.length === 0}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Export CSV
                </button>
              )}
              {ledger === "collection-receipt" && (
                <button
                  type="button"
                  onClick={() =>
                    void exportCollectionReceiptsToXlsx(filteredCollectionReceipts)
                  }
                  disabled={filteredCollectionReceipts.length === 0}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Export all
                </button>
              )}
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Bookkeeping ledger"
            className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1"
          >
            {BOOKKEEPING_LEDGERS.map((value) => {
              const isActive = ledger === value;
              return (
                <Fragment key={value}>
                  {value === SECOND_GROUP_START && <GroupDivider className="my-1 mx-1" />}
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => selectLedger(value)}
                    className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 ${
                      isActive
                        ? "bg-white text-brand-700 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {BOOKKEEPING_LEDGER_LABELS[value]}
                  </button>
                </Fragment>
              );
            })}
          </div>

          {ledger === "billables" && (
            <BillableFiltersBar
              filters={billableFilters}
              clients={clients}
              onChange={setBillableFilters}
            />
          )}

          {ledger === "expenses" && (
            <ExpenseFiltersBar
              filters={expenseFilters}
              onChange={setExpenseFilters}
            />
          )}

          {ledger === "collection-receipt" && (
            <label className="relative block w-full sm:max-w-xs">
              <span className="sr-only">Search by OR number</span>
              <svg
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.8}
                stroke="currentColor"
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
              </svg>
              <input
                type="search"
                inputMode="numeric"
                value={orSearch}
                onChange={(e) => setOrSearch(e.target.value)}
                placeholder="Search OR number"
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
              />
            </label>
          )}

          {ledger === "disbursement" && (
            <p
              role="status"
              className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800"
            >
              Not yet usable. Features to be discussed.
            </p>
          )}
        </div>

        <LedgerTable
          ledger={ledger}
          billables={filteredBillables}
          hasBillableFilters={hasActiveBillableFilters(billableFilters)}
          expenses={filteredExpenses}
          hasExpenseFilters={hasActiveExpenseFilters(expenseFilters)}
          disbursements={disbursements}
          collectionReceipts={filteredCollectionReceipts}
          hasOrSearch={orSearch.trim().length > 0}
          onLog={() => openLogForm(ledger)}
          onEditDisbursement={openEditDisbursement}
          onEditReceipt={openEditReceipt}
          onEditBillable={openEditBillable}
          onDeleteBillable={(billable) => {
            setDeleteError(null);
            setDeletingBillable(billable);
          }}
          onEditExpense={openEditExpense}
          onDeleteExpense={(expense) => {
            setDeleteError(null);
            setDeletingExpense(expense);
          }}
        />
      </section>

      <LogBillableModal
        isOpen={openForm === "billables"}
        isSaving={isSaving}
        error={saveError}
        clients={clients}
        billable={editingBillable}
        onClose={closeForm}
        onSave={handleSaveBillable}
      />
      <DeleteBillableModal
        billable={deletingBillable}
        isDeleting={isDeleting}
        error={deleteError}
        onClose={() => {
          if (isDeleting) return;
          setDeletingBillable(null);
          setDeleteError(null);
        }}
        onConfirm={handleDeleteBillable}
      />
      <LogExpenseModal
        isOpen={openForm === "expenses"}
        isSaving={isSaving}
        error={saveError}
        employees={employees}
        trucks={trucks}
        suppliers={suppliers}
        expense={editingExpense}
        onClose={closeForm}
        onSave={handleSaveExpense}
      />
      <DeleteExpenseModal
        expense={deletingExpense}
        isDeleting={isDeleting}
        error={deleteError}
        onClose={() => {
          if (isDeleting) return;
          setDeletingExpense(null);
          setDeleteError(null);
        }}
        onConfirm={handleDeleteExpense}
      />
      <LogDisbursementModal
        isOpen={openForm === "disbursement"}
        suppliers={suppliers}
        disbursement={editingDisbursement}
        isSaving={isSaving}
        error={saveError}
        onClose={closeForm}
        onSave={handleSaveDisbursement}
      />
      <LogCollectionReceiptModal
        isOpen={openForm === "collection-receipt"}
        isSaving={isSaving}
        error={saveError}
        clients={clients}
        billables={billables}
        collectedBillableIds={collectedBillableIds}
        receipt={editingReceipt}
        onClose={closeForm}
        onSave={handleSaveCollectionReceipt}
      />
    </div>
  );
}

function DashboardStat({
  label,
  value,
  hint,
  compact = false,
}: {
  label: string;
  value: string;
  hint?: string;
  compact?: boolean;
}) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
        {label}
      </p>
      <p
        className={`mt-2 font-bold tabular-nums tracking-tight text-slate-900 ${
          compact ? "text-2xl" : "text-3xl"
        }`}
      >
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

function LedgerTable({
  ledger,
  billables,
  hasBillableFilters,
  expenses,
  hasExpenseFilters,
  disbursements,
  collectionReceipts,
  hasOrSearch,
  onLog,
  onEditDisbursement,
  onEditReceipt,
  onEditBillable,
  onDeleteBillable,
  onEditExpense,
  onDeleteExpense,
}: {
  ledger: BookkeepingLedger;
  billables: BillableUi[];
  hasBillableFilters: boolean;
  expenses: ExpenseUi[];
  hasExpenseFilters: boolean;
  disbursements: DisbursementUi[];
  collectionReceipts: CollectionReceiptUi[];
  hasOrSearch: boolean;
  onLog: () => void;
  onEditDisbursement: (disbursement: DisbursementUi) => void;
  onEditReceipt: (receipt: CollectionReceiptUi) => void;
  onEditBillable: (billable: BillableUi) => void;
  onDeleteBillable: (billable: BillableUi) => void;
  onEditExpense: (expense: ExpenseUi) => void;
  onDeleteExpense: (expense: ExpenseUi) => void;
}) {
  if (ledger === "billables") {
    return (
      <DataTable
        columns={[
          "Date",
          "Invoice no.",
          "Buyer",
          "Address",
          "VAT Reg. No.",
          "Total invoice amount",
          "Taxable amount",
          "Output tax",
          "Withholding tax",
          "Total tax",
          "Total amount due",
          "Logged by",
          "Actions",
        ]}
        emptyTitle={
          hasBillableFilters ? "No billables match these filters" : "No billables yet"
        }
        emptyDescription={
          hasBillableFilters
            ? "Try another client or date range."
            : "Log an invoice to see it in this table."
        }
        onLog={hasBillableFilters ? undefined : onLog}
        isEmpty={billables.length === 0}
      >
        {billables.map((row) => (
          <tr key={row.id} className="hover:bg-slate-50">
            <td className="whitespace-nowrap px-4 py-3 text-slate-700">
              {row.date}
            </td>
            <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
              {row.invoiceNo}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-slate-900">
              {row.buyerName || "—"}
            </td>
            <td className="max-w-xs px-4 py-3 text-slate-500">
              {row.buyerAddress || "—"}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-slate-700">
              {row.vatRegNo}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-slate-700">
              {formatCurrency(row.totalInvoiceAmt)}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-slate-700">
              {formatCurrency(row.taxableAmt)}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-slate-700">
              {formatCurrency(row.outputTax)}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-slate-700">
              {formatCurrency(row.withholdingTax)}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-slate-700">
              {formatCurrency(row.totalTax)}
            </td>
            <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
              {formatCurrency(billableAmountDue(row.totalInvoiceAmt, row.withholdingTax))}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-slate-700">
              {row.createdByName}
            </td>
            <td className="whitespace-nowrap px-4 py-3">
              <BillableRowActions
                onEdit={() => onEditBillable(row)}
                onDelete={() => onDeleteBillable(row)}
              />
            </td>
          </tr>
        ))}
      </DataTable>
    );
  }

  if (ledger === "expenses") {
    return (
      <DataTable
        columns={[
          "Date",
          "Name and address",
          "Total invoice amount",
          "Invoice no.",
          "VAT Reg. No.",
          "VAT purchase",
          "Input tax",
          "Description",
          "Logged by",
          "Actions",
        ]}
        emptyTitle={
          hasExpenseFilters
            ? "No expenses match these filters"
            : "No expenses yet"
        }
        emptyDescription={
          hasExpenseFilters
            ? "Try another category, date, or search."
            : "Log a company cost to see it in this table."
        }
        onLog={hasExpenseFilters ? undefined : onLog}
        isEmpty={expenses.length === 0}
      >
        {expenses.map((row) => (
          <tr key={row.id} className="hover:bg-slate-50">
            <td className="whitespace-nowrap px-4 py-3 text-slate-700">
              {row.date}
            </td>
            <td className="max-w-xs px-4 py-3 text-slate-900">
              {row.address || "—"}
            </td>
            <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
              {formatCurrency(row.amount)}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-slate-700">
              {row.invoiceNo || "—"}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-slate-700">
              {row.vatRegNo || "—"}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-slate-700">
              {formatCurrency(row.vatPurchase)}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-slate-700">
              {formatCurrency(row.inputTax)}
            </td>
            <td className="max-w-xs px-4 py-3 text-slate-500">
              {row.description || "—"}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-slate-700">
              {row.createdByName}
            </td>
            <td className="whitespace-nowrap px-4 py-3">
              <BillableRowActions
                editLabel="Edit expense"
                deleteLabel="Delete expense"
                onEdit={() => onEditExpense(row)}
                onDelete={() => onDeleteExpense(row)}
              />
            </td>
          </tr>
        ))}
      </DataTable>
    );
  }

  if (ledger === "disbursement") {
    return (
      <DataTable
        columns={[
          "Date",
          "Payee",
          "Amount",
          "Invoice no.",
          "VAT Reg. No.",
          "Reference no.",
          "Description",
          "Logged by",
          "Actions",
        ]}
        emptyTitle="No disbursements yet"
        emptyDescription="Log a payout to see it in this table."
        onLog={onLog}
        isEmpty={disbursements.length === 0}
      >
        {disbursements.map((row) => (
          <tr key={row.id} className="hover:bg-slate-50">
            <td className="whitespace-nowrap px-4 py-3 text-slate-700">
              {row.date}
            </td>
            <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
              {row.payee}
            </td>
            <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
              {formatCurrency(row.amount)}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-slate-700">
              {row.invoiceNo || "—"}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-slate-700">
              {row.vatRegNo || "—"}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-slate-700">
              {row.referenceNo || "—"}
            </td>
            <td className="max-w-xs px-4 py-3 text-slate-500">
              {row.description || "—"}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-slate-700">
              {row.createdByName}
            </td>
            <td className="whitespace-nowrap px-4 py-3">
              <BillableRowActions
                editLabel="Edit disbursement"
                onEdit={() => onEditDisbursement(row)}
              />
            </td>
          </tr>
        ))}
      </DataTable>
    );
  }

  return (
    <DataTable
      columns={[
        "Export",
        "Client",
        "OR number",
        "SI / invoice no.",
        "Buyer name",
        "Buyer address",
        "VAT Reg. No.",
        "Total amount due",
        "Collection amount",
        "Payment details",
        "Date paid",
        "Who paid",
        "Who received",
        "Logged by",
        "Actions",
      ]}
      emptyTitle={hasOrSearch ? "No receipts match that OR number" : "No collection receipts yet"}
      emptyDescription={
        hasOrSearch ? "Check the number or clear the search." : "Log an official receipt to see it in this table."
      }
      onLog={hasOrSearch ? undefined : onLog}
      isEmpty={collectionReceipts.length === 0}
    >
      {collectionReceipts.flatMap((row) => {
        // One table row per SI; receipt-level cells span all of them.
        const items = row.items.length > 0 ? row.items : [null];
        const span = items.length;
        const receiptCell = "px-4 py-3 align-top";
        return items.map((item, index) => (
          <tr
            key={`${row.id}-${item?.id ?? "none"}`}
            className={index === span - 1 ? "hover:bg-slate-50" : "border-b-0 hover:bg-slate-50"}
          >
            {index === 0 && (
              <>
                <td rowSpan={span} className={receiptCell}>
                  <button
                    type="button"
                    onClick={() => void exportCollectionReceiptsToXlsx([row])}
                    title={`Download OR ${row.orNumber} as an Excel receipt`}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                  >
                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" />
                    </svg>
                    Export
                  </button>
                </td>
                <td rowSpan={span} className={`${receiptCell} whitespace-nowrap font-medium text-slate-900`}>
                  {row.clientName || "—"}
                </td>
                <td rowSpan={span} className={`${receiptCell} whitespace-nowrap text-slate-700`}>
                  {row.orNumber}
                </td>
              </>
            )}
            <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
              {item?.invoiceNo ?? <span className="text-slate-400">—</span>}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-slate-700">
              {item?.buyerName || "—"}
            </td>
            <td className="max-w-xs px-4 py-3 text-slate-500">{item?.buyerAddress || "—"}</td>
            <td className="whitespace-nowrap px-4 py-3 text-slate-700">{item?.vatRegNo || "—"}</td>
            <td className="whitespace-nowrap px-4 py-3 text-slate-700">
              {item ? formatCurrency(item.amountDue) : "—"}
            </td>
            {index === 0 && (
              <>
                <td rowSpan={span} className={`${receiptCell} whitespace-nowrap font-medium text-slate-900`}>
                  {formatCurrency(row.collectionAmount)}
                </td>
                <td rowSpan={span} className={`${receiptCell} whitespace-nowrap text-slate-700`}>
                  {row.paymentDetails || "—"}
                </td>
                <td rowSpan={span} className={`${receiptCell} whitespace-nowrap text-slate-700`}>
                  {row.datePaid}
                </td>
                <td rowSpan={span} className={`${receiptCell} whitespace-nowrap text-slate-700`}>
                  {row.whoPaid}
                </td>
                <td rowSpan={span} className={`${receiptCell} whitespace-nowrap text-slate-700`}>
                  {row.whoReceived}
                </td>
                <td rowSpan={span} className={`${receiptCell} whitespace-nowrap text-slate-700`}>
                  {row.createdByName}
                </td>
                <td rowSpan={span} className={receiptCell}>
                  <BillableRowActions
                    editLabel={`Edit OR ${row.orNumber}`}
                    onEdit={() => onEditReceipt(row)}
                  />
                </td>
              </>
            )}
          </tr>
        ));
      })}
    </DataTable>
  );
}

function DataTable({
  columns,
  emptyTitle,
  emptyDescription,
  onLog,
  isEmpty,
  children,
}: {
  columns: string[];
  emptyTitle: string;
  emptyDescription: string;
  onLog?: () => void;
  isEmpty: boolean;
  children: ReactNode;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50">
          <tr>
            {columns.map((col) => (
              <th
                key={col}
                className="whitespace-nowrap px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-slate-500"
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {isEmpty ? (
            <tr>
              <td colSpan={columns.length}>
                <EmptyState
                  icon={
                    <svg
                      className="h-6 w-6"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth={1.5}
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25H12"
                      />
                    </svg>
                  }
                  title={emptyTitle}
                  description={emptyDescription}
                  action={
                    onLog ? (
                      <button
                        type="button"
                        onClick={onLog}
                        className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800"
                      >
                        Log entry
                      </button>
                    ) : undefined
                  }
                />
              </td>
            </tr>
          ) : (
            children
          )}
        </tbody>
      </table>
    </div>
  );
}
