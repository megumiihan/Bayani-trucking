"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { formatCurrency, type Employee } from "@/lib/mockData";
import { formatTruckLabel, type Truck } from "@/lib/trucks";
import {
  getCalculationTypeLabel,
  isLivestockClient,
  isPlatformClient,
  isWeightClient,
  type Client,
} from "@/lib/clients";
import { LIVESTOCK_MAX_HEADS } from "@/lib/livestock";
import type { DestinationRouteRate } from "@/lib/rates";
import {
  pickDefaultRouteRate,
  uniqueDestinationRouteNames,
} from "@/lib/rates";
import {
  calculateLivestockPayout,
  calculatePlatformPayout,
  calculateWeightPayout,
  hasAssignedHelper,
} from "@/lib/calculations";
import { fractionToPercentInput } from "@/lib/platform";
import { uniqueWeightRouteNames, weightTiersForRoute } from "@/lib/weight";
import { saveShipment } from "@/lib/actions/shipment";
import { useRole } from "@/context/RoleContext";
import PageHeader from "@/components/ui/PageHeader";
import SearchableSelect from "@/components/ui/SearchableSelect";
import { inputClass } from "@/components/ui/formStyles";

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function scrollToTop() {
  window.scrollTo({
    top: 0,
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth",
  });
}

interface ShipmentInputFormProps {
  employees: Employee[];
  trucks: Truck[];
  clients: Client[];
  routes: DestinationRouteRate[];
}

export default function ShipmentInputForm({
  employees,
  trucks,
  clients,
  routes,
}: ShipmentInputFormProps) {
  const router = useRouter();
  const { isAdmin: isRealAdmin, isSecretary } = useRole();
  // Office roles see the payout preview while logging.
  const isAdmin = isRealAdmin || isSecretary;

  const defaultClient = clients[0];

  const initialForm = {
    date: todayISO(),
    truckId: "",
    plateNumber: "",
    client: defaultClient?.name ?? "",
    shipmentNumber: "",
    clientNumber: defaultClient?.id ?? "",
    waybillNumber: "",
    farthestRoute: "",
    driver: "",
    helper: "",
    hasExtraHelper: false,
    extraHelper: "",
    extraHelperNote: "",
    remarks: "",
    pigheadCount: "",
    platformRate: "",
    weightKg: "",
  };

  const [form, setForm] = useState(initialForm);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const drivers = useMemo(
    () =>
      employees.filter(
        (employee) => employee.role === "Driver" && employee.tenureStatus !== "inactive"
      ),
    [employees]
  );

  const helpers = useMemo(
    () =>
      employees.filter(
        (employee) => employee.role === "Helper" && employee.tenureStatus !== "inactive"
      ),
    [employees]
  );

  const activeTrucks = useMemo(
    () => trucks.filter((truck) => truck.isActive),
    [trucks]
  );

  const selectedClient = clients.find((client) => client.name === form.client);
  const usesDestinationRates = selectedClient?.calculationType === "Destination";
  const usesLivestockRates = isLivestockClient(selectedClient);
  const usesPlatformRates = isPlatformClient(selectedClient);
  const usesWeightRates = isWeightClient(selectedClient);
  const clientWeightRoutes = routes.filter(
    (route) => route.client === form.client && route.weightKg != null
  );
  const weightRouteNames = uniqueWeightRouteNames(clientWeightRoutes);
  const weightKgOptions = weightTiersForRoute(
    clientWeightRoutes,
    form.farthestRoute
  );
  const selectedWeightRoute = clientWeightRoutes.find(
    (route) =>
      route.routeName === form.farthestRoute &&
      String(route.weightKg) === form.weightKg
  );
  const selectedDriver = employees.find((employee) => employee.name === form.driver);
  const selectedHelper = employees.find((employee) => employee.name === form.helper);
  const selectedExtraHelper = employees.find(
    (employee) => employee.name === form.extraHelper
  );
  const hasHelper = hasAssignedHelper(form.helper);
  const driverAsHelper = hasHelper && selectedHelper?.role === "Driver";
  // Outside Bounty (weight), a driver logged as the helper earns the driver rate.
  const helperPaidAsDriver = driverAsHelper && !usesWeightRates;
  const helperOptions = useMemo(() => [...helpers, ...drivers], [helpers, drivers]);
  const livestockRoutes = routes.filter(
    (route) => route.client === form.client
  );
  const selectedLivestockRoute = livestockRoutes.find(
    (route) => route.routeName === form.farthestRoute
  );
  const driverBase = selectedLivestockRoute?.driverBaseRate ?? 0;
  const helperBase = selectedLivestockRoute?.helperBaseRate ?? 0;
  const driverHeadRate = selectedClient?.pigheadDriverRate ?? null;
  const helperHeadRate = selectedClient?.pigheadHelperRate ?? null;

  const routeOptions = useMemo(() => {
    if (usesDestinationRates) {
      return uniqueDestinationRouteNames(routes, form.client);
    }
    return [];
  }, [form.client, routes, usesDestinationRates]);

  const selectedRoute = useMemo(
    () =>
      usesDestinationRates && form.farthestRoute
        ? pickDefaultRouteRate(
            routes.filter(
              (route) =>
                route.client === form.client &&
                route.routeName === form.farthestRoute &&
                route.weightKg == null
            )
          )
        : undefined,
    [form.client, form.farthestRoute, routes, usesDestinationRates]
  );

  const basePayoutPreview = useMemo(() => {
    if (usesLivestockRates && driverHeadRate != null && helperHeadRate != null) {
      return calculateLivestockPayout({
        pighead: Number(form.pigheadCount),
        driverBase,
        helperBase,
        driverRate: driverHeadRate,
        helperRate: helperHeadRate,
        hasExtraHelper: form.hasExtraHelper,
        hasHelper,
      });
    }
    if (usesWeightRates && selectedWeightRoute) {
      return calculateWeightPayout({
        helperRate: selectedWeightRoute.helperBaseRate,
        driverRate: selectedWeightRoute.driverBaseRate,
        sameDriverRate: selectedWeightRoute.sameDriverRate ?? NaN,
        newHelperRate: selectedWeightRoute.newHelperRate ?? NaN,
        newDriverRate: selectedWeightRoute.newDriverRate ?? NaN,
        driverExp: selectedDriver?.bountyExp ?? null,
        helperExp: selectedHelper?.bountyExp ?? null,
        extraHelperExp: selectedExtraHelper?.bountyExp ?? null,
        driverAsHelper,
        samePerson: Boolean(
          selectedDriver && selectedHelper && selectedDriver.id === selectedHelper.id
        ),
        hasExtraHelper: form.hasExtraHelper,
        hasHelper,
      });
    }
    if (
      usesPlatformRates &&
      selectedClient?.platformShare != null &&
      selectedClient.platformDriverRate != null &&
      selectedClient.platformHelperRate != null
    ) {
      return calculatePlatformPayout({
        platformRate: Number(form.platformRate),
        platformShare: selectedClient.platformShare,
        platformDriverRate: selectedClient.platformDriverRate,
        platformHelperRate: selectedClient.platformHelperRate,
        hasExtraHelper: form.hasExtraHelper,
        hasHelper,
      });
    }
    if (usesDestinationRates && form.farthestRoute && selectedRoute) {
      return {
        driverPayout: selectedRoute.driverBaseRate,
        helperPayout: hasHelper ? selectedRoute.helperBaseRate : 0,
        extraHelperPayout: form.hasExtraHelper
          ? selectedRoute.extraHelperBaseRate
          : 0,
      };
    }
    return null;
  }, [
    driverBase,
    driverHeadRate,
    form.client,
    form.farthestRoute,
    form.hasExtraHelper,
    form.helper,
    hasHelper,
    form.pigheadCount,
    form.platformRate,
    form.weightKg,
    helperBase,
    helperHeadRate,
    selectedClient,
    selectedRoute,
    usesDestinationRates,
    usesLivestockRates,
    usesPlatformRates,
    usesWeightRates,
    selectedWeightRoute,
    selectedDriver,
    selectedHelper,
    selectedExtraHelper,
    driverAsHelper,
  ]);

  const payoutPreview =
    basePayoutPreview && helperPaidAsDriver
      ? { ...basePayoutPreview, helperPayout: basePayoutPreview.driverPayout }
      : basePayoutPreview;

  const updateField = <K extends keyof typeof form>(
    key: K,
    value: (typeof form)[K]
  ) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handleTruckChange = (truckId: string) => {
    const truck = trucks.find((entry) => entry.id === truckId);
    if (!truck) return;

    setForm((current) => ({
      ...current,
      truckId: truck.id,
      plateNumber: truck.plateNumber,
    }));
  };

  const handleClientChange = (clientName: string) => {
    const client = clients.find((entry) => entry.name === clientName);
    if (!client) return;

    setForm((current) => ({
      ...current,
      client: client.name,
      clientNumber: client.id,
      farthestRoute: "",
      pigheadCount: "",
      platformRate: "",
      weightKg: "",
    }));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.farthestRoute || isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage(null);
    setShowSuccess(false);

    const result = await saveShipment({
      date: form.date,
      truckId: form.truckId || null,
      plateNumber: form.plateNumber,
      client: form.client,
      clientNumber: form.clientNumber,
      shipmentNumber: form.shipmentNumber,
      waybillNumber: form.waybillNumber,
      farthestRoute: form.farthestRoute,
      driver: form.driver,
      helper: form.helper,
      hasExtraHelper: form.hasExtraHelper,
      extraHelper: form.extraHelper,
      extraHelperNote: form.extraHelperNote,
      remarks: form.remarks,
      pigheadCount: usesLivestockRates ? Number(form.pigheadCount) : null,
      platformRate: usesPlatformRates ? Number(form.platformRate) : null,
      weightKg: usesWeightRates ? Number(form.weightKg) : null,
    });

    setIsSubmitting(false);

    if (!result.success) {
      setErrorMessage(result.error);
      scrollToTop();
      return;
    }

    setShowSuccess(true);
    setForm({ ...initialForm, date: todayISO() });
    router.refresh();

    scrollToTop();
    setTimeout(() => setShowSuccess(false), 5000);
  };

  return (
    <div>
      <PageHeader title="New Shipment" />

      {errorMessage && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <svg
            className="mt-0.5 h-5 w-5 shrink-0 text-red-600"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z"
            />
          </svg>
          <div>
            <p className="font-medium">Could not save shipment</p>
            <p className="mt-1 text-red-700">{errorMessage}</p>
          </div>
        </div>
      )}

      {showSuccess && (
        <div
          role="status"
          aria-live="polite"
          className="mb-6 flex items-center gap-3 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800"
        >
          <svg
            className="h-5 w-5 shrink-0 text-green-600"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
            />
          </svg>
          <span className="font-medium">Shipment saved.</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className={`grid grid-cols-1 gap-6 ${isAdmin ? "lg:grid-cols-3" : ""}`}
      >
        <div className="space-y-5 lg:col-span-2">
          <FormSection title="Delivery Details">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Date" required>
                <input
                  type="date"
                  required
                  value={form.date}
                  onChange={(e) => updateField("date", e.target.value)}
                  className={inputClass}
                />
              </Field>

              <Field label="Truck" required>
                <select
                  required
                  value={form.truckId}
                  onChange={(e) => handleTruckChange(e.target.value)}
                  className={inputClass}
                >
                  <option value="">Select truck</option>
                  {activeTrucks.map((truck) => (
                    <option key={truck.id} value={truck.id}>
                      {formatTruckLabel(truck)}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Client" required>
                <select
                  required
                  value={form.client}
                  onChange={(e) => handleClientChange(e.target.value)}
                  className={inputClass}
                >
                  {clients.map((client) => (
                    <option key={client.id} value={client.name}>
                      {client.name}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Shipment Number" required>
                <input
                  type="text"
                  required
                  placeholder="e.g. SHP-2026-07240"
                  value={form.shipmentNumber}
                  onChange={(e) => updateField("shipmentNumber", e.target.value)}
                  className={inputClass}
                />
              </Field>

              <Field label="Waybill Number" required>
                <input
                  type="text"
                  required
                  placeholder="e.g. WB-887999"
                  value={form.waybillNumber}
                  onChange={(e) => updateField("waybillNumber", e.target.value)}
                  className={inputClass}
                />
              </Field>

              <Field
                label={
                  usesPlatformRates || usesWeightRates
                    ? "Destination"
                    : "Farthest Route"
                }
                required
                className="sm:col-span-2"
              >
                {usesWeightRates ? (
                  <select
                    required
                    value={form.farthestRoute}
                    onChange={(e) => {
                      updateField("farthestRoute", e.target.value);
                      updateField("weightKg", "");
                    }}
                    className={inputClass}
                  >
                    <option value="">Select destination</option>
                    {weightRouteNames.map((routeName) => (
                      <option key={routeName} value={routeName}>
                        {routeName}
                      </option>
                    ))}
                  </select>
                ) : usesPlatformRates ? (
                  <input
                    type="text"
                    required
                    placeholder="e.g. BGC, Taguig"
                    value={form.farthestRoute}
                    onChange={(e) => updateField("farthestRoute", e.target.value)}
                    className={inputClass}
                  />
                ) : usesDestinationRates ? (
                  <SearchableSelect
                    options={routeOptions}
                    value={form.farthestRoute}
                    onChange={(routeName) => updateField("farthestRoute", routeName)}
                    placeholder="Type to search farthest route…"
                    required
                  />
                ) : livestockRoutes.length > 0 ? (
                  <select
                    required
                    value={form.farthestRoute}
                    onChange={(e) => updateField("farthestRoute", e.target.value)}
                    className={inputClass}
                  >
                    <option value="">Select farthest route</option>
                    {livestockRoutes.map((route) => (
                      <option key={route.id} value={route.routeName}>
                        {route.routeName}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    placeholder="Enter farthest route or delivery details…"
                    value={form.farthestRoute}
                    onChange={(e) => updateField("farthestRoute", e.target.value)}
                    className={inputClass}
                  />
                )}
              </Field>

              {usesWeightRates && (
                <Field label="Weight (kg)" required>
                  <select
                    required
                    value={form.weightKg}
                    onChange={(e) => updateField("weightKg", e.target.value)}
                    className={inputClass}
                    disabled={!form.farthestRoute}
                  >
                    <option value="">
                      {form.farthestRoute
                        ? "Select weight tier"
                        : "Select a destination first"}
                    </option>
                    {weightKgOptions.map((kg) => (
                      <option key={kg} value={kg}>
                        {Number(kg).toLocaleString("en-PH")} kg
                      </option>
                    ))}
                  </select>
                </Field>
              )}

              {usesPlatformRates && (
                <Field label="Platform rate" required>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0.01}
                    step="0.01"
                    required
                    value={form.platformRate}
                    onChange={(e) => updateField("platformRate", e.target.value)}
                    placeholder="e.g. 10000"
                    className={inputClass}
                  />
                  <span className="mt-1.5 block text-pretty text-xs leading-relaxed text-gray-500">
                    Full trip rate before the platform share. After{" "}
                    {fractionToPercentInput(selectedClient?.platformShare)}%
                    share: driver{" "}
                    {fractionToPercentInput(selectedClient?.platformDriverRate)}%
                    · helper{" "}
                    {fractionToPercentInput(selectedClient?.platformHelperRate)}%
                  </span>
                </Field>
              )}

              {usesLivestockRates && (
                <Field label="Number of heads" required>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={LIVESTOCK_MAX_HEADS}
                    step={1}
                    required
                    value={form.pigheadCount}
                    onChange={(e) => updateField("pigheadCount", e.target.value)}
                    placeholder="e.g. 8"
                    className={inputClass}
                  />
                </Field>
              )}

              <Field label="Remarks" className="sm:col-span-2">
                <textarea
                  name="remarks"
                  rows={3}
                  placeholder="Optional notes about this delivery…"
                  value={form.remarks}
                  onChange={(e) => updateField("remarks", e.target.value)}
                  className={inputClass}
                />
              </Field>
            </div>
          </FormSection>

          <FormSection title="Crew Assignment">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Driver" required>
                <select
                  required
                  value={form.driver}
                  onChange={(e) => updateField("driver", e.target.value)}
                  className={inputClass}
                >
                  <option value="">Select driver</option>
                  {drivers.map((driver) => (
                    <option key={driver.id} value={driver.name}>
                      {driver.name}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Helper">
                <select
                  value={form.helper}
                  onChange={(e) => updateField("helper", e.target.value)}
                  className={inputClass}
                >
                  <option value="">Not applicable</option>
                  {helperOptions.map((helper) => (
                    <option key={helper.id} value={helper.name}>
                      {helper.role === "Driver"
                        ? `${helper.name} (driver)`
                        : helper.name}
                    </option>
                  ))}
                </select>
                {usesWeightRates && driverAsHelper && (
                  <span className="mt-1 block text-xs text-amber-700">
                    This helper is a driver. Payout uses the same-driver rate.
                  </span>
                )}
                {helperPaidAsDriver && (
                  <span className="mt-1 block text-xs text-amber-700">
                    This helper is a driver. Payout uses the driver rate.
                  </span>
                )}
              </Field>
            </div>

            <div className="mt-5 border-t border-gray-100 pt-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-gray-900">Extra Helper</p>
                  <p className="text-xs text-gray-500">
                    Enable if an additional helper joined this run
                  </p>
                </div>
                <ToggleSwitch
                  ariaLabel="Extra helper"
                  checked={form.hasExtraHelper}
                  onChange={(checked) => {
                    updateField("hasExtraHelper", checked);
                    if (!checked) {
                      updateField("extraHelper", "");
                      updateField("extraHelperNote", "");
                    }
                  }}
                />
              </div>

              {form.hasExtraHelper && (
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="Extra Helper Name" required>
                    <select
                      required
                      value={form.extraHelper}
                      onChange={(e) => updateField("extraHelper", e.target.value)}
                      className={inputClass}
                    >
                      <option value="">Select extra helper</option>
                      {helpers.map((helper) => (
                        <option key={helper.id} value={helper.name}>
                          {helper.name}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field label="Reason for Extra Helper" required>
                    <input
                      type="text"
                      placeholder="e.g. Heavy load at warehouse…"
                      value={form.extraHelperNote}
                      onChange={(e) =>
                        updateField("extraHelperNote", e.target.value)
                      }
                      className={inputClass}
                    />
                  </Field>
                </div>
              )}
            </div>
          </FormSection>

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            {isSubmitting && (
              <svg
                className="h-4 w-4 animate-spin motion-reduce:animate-none"
                fill="none"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 0 1 8-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 0 1 4 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
            )}
            {isSubmitting ? "Saving…" : "Save Shipment"}
          </button>
        </div>

        {isAdmin && (
        <aside className="lg:col-span-1">
          <div className="sticky top-24 rounded-xl border border-brand-100 bg-brand-50 p-5 shadow-sm">
            <h2 className="text-base font-semibold text-brand-900">
              Payout preview
            </h2>

            {payoutPreview ? (
              <div className="mt-4 space-y-4">
                <div className="border-b border-brand-200 pb-4">
                  <p className="font-semibold text-gray-900">
                    {form.client} · {form.farthestRoute}
                  </p>
                  <p className="mt-0.5 text-xs text-brand-700">
                    {usesLivestockRates
                      ? `₱${driverBase} + ${form.pigheadCount || 0} × ₱${driverHeadRate ?? 0} driver · ₱${helperBase} + ${form.pigheadCount || 0} × ₱${helperHeadRate ?? 0} helper`
                      : usesWeightRates
                        ? `${form.weightKg ? Number(form.weightKg).toLocaleString("en-PH") : "—"} kg${driverAsHelper ? " · same-driver rate" : ""}`
                        : usesPlatformRates
                          ? `₱${form.platformRate || 0} − ${fractionToPercentInput(selectedClient?.platformShare)}% share · driver ${fractionToPercentInput(selectedClient?.platformDriverRate)}% · helper ${fractionToPercentInput(selectedClient?.platformHelperRate)}%`
                          : "Estimated rates — final payout may vary once distance is confirmed by operations"}
                  </p>
                </div>

                <PayoutRow
                  label={form.driver ? `Driver — ${form.driver}` : "Driver"}
                  amount={payoutPreview.driverPayout}
                />
                {(form.helper || payoutPreview.helperPayout > 0) && (
                  <PayoutRow
                    label={form.helper ? `Helper — ${form.helper}` : "Helper"}
                    amount={payoutPreview.helperPayout}
                  />
                )}

                {form.hasExtraHelper && (
                  <PayoutRow
                    label={
                      form.extraHelper
                        ? `Extra helper — ${form.extraHelper}`
                        : "Extra helper"
                    }
                    amount={payoutPreview.extraHelperPayout}
                  />
                )}

                <div className="border-t border-brand-200 pt-4">
                  <PayoutRow
                    label="Total Crew Payout"
                    amount={
                      payoutPreview.driverPayout +
                      payoutPreview.helperPayout +
                      payoutPreview.extraHelperPayout
                    }
                    emphasized
                  />
                </div>
              </div>
            ) : (
              <p className="mt-2 text-pretty text-sm text-brand-700">
                {usesLivestockRates
                  ? "Pick a farthest route and number of heads."
                  : usesWeightRates
                    ? "Pick a destination and weight tier."
                    : usesPlatformRates
                      ? "Enter a destination and platform rate."
                      : usesDestinationRates
                        ? "Pick a farthest route."
                        : selectedClient
                          ? `No payout preview for ${getCalculationTypeLabel(selectedClient.calculationType).toLowerCase()} clients.`
                          : "Pick a client."}
              </p>
            )}
          </div>
        </aside>
        )}
      </form>
    </div>
  );
}

function FormSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <h2 className="mb-4 text-base font-semibold text-gray-900">{title}</h2>
      {children}
    </section>
  );
}

function Field({
  label,
  required,
  className = "",
  children,
}: {
  label: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-sm font-medium text-gray-700">
        {label}
        {required && (
          <span className="text-red-600" aria-hidden="true">
            {" "}*
          </span>
        )}
      </span>
      {children}
    </label>
  );
}

function PayoutRow({
  label,
  amount,
  emphasized = false,
}: {
  label: string;
  amount: number;
  emphasized?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span
        className={`min-w-0 break-words text-sm ${emphasized ? "font-semibold text-gray-900" : "text-gray-600"}`}
      >
        {label}
      </span>
      <span
        className={`shrink-0 font-mono tabular-nums ${emphasized ? "text-lg font-bold text-brand-800" : "font-semibold text-gray-900"}`}
      >
        {formatCurrency(amount)}
      </span>
    </div>
  );
}

function ToggleSwitch({
  checked,
  onChange,
  ariaLabel,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange(!checked)}
      onKeyDown={(event) => {
        if (event.key === " " || event.key === "Enter") {
          event.preventDefault();
          onChange(!checked);
        }
      }}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 ${
        checked ? "bg-brand-600" : "bg-gray-200"
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition-transform ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}
  