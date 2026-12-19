// OPD queue: today's tokens by doctor, call-in, consultation with prescription, and new visits at the front desk.
import { useMemo, useState } from "react";
import { Table } from "@astryxdesign/core/Table";
import { Toolbar } from "@astryxdesign/core/Toolbar";
import { Selector } from "@astryxdesign/core/Selector";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@astryxdesign/core/SegmentedControl";
import { Button } from "@astryxdesign/core/Button";
import { Token } from "@astryxdesign/core/Token";
import { Text } from "@astryxdesign/core/Text";
import { Grid } from "@astryxdesign/core/Grid";
import { VStack } from "@astryxdesign/core/VStack";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { TabList, Tab } from "@astryxdesign/core/TabList";
import { PatientLink } from "../components/PatientLink";
import { useStore } from "../store";
import { Page, Stat } from "../components/Page";
import type { Appointment, Visit } from "../lib/types";
import { doctorOf, fmtTime, patientOf, sinceText, today } from "../lib/util";
import { NewVisitDialog } from "./opd/NewVisitDialog";
import { ConsultDialog } from "./opd/ConsultDialog";
import { RxDialog } from "./opd/RxDialog";
import { drSurname, visitColor } from "./opd/common";
import { Appointments } from "./opd/Appointments";

const STATUS_ORDER: Record<Visit["status"], number> = {
  "In consultation": 0,
  Waiting: 1,
  Completed: 2,
};

export default function Opd() {
  const { S, update, openPatient, now, me } = useStore();
  // A doctor login linked to a doctor opens on their own queue; they can still switch to all doctors.
  const [doc, setDoc] = useState(me.role === "Doctor" && me.doc && S.doctors.some((d) => d.id === me.doc) ? me.doc : "all");
  const [status, setStatus] = useState("active");
  const [isNewOpen, setIsNewOpen] = useState(false);
  const [consultId, setConsultId] = useState<string | null>(null);
  const [rxId, setRxId] = useState<string | null>(null);
  const [view, setView] = useState("queue");
  const [checkIn, setCheckIn] = useState<Appointment | undefined>(undefined);

  const day = today();
  const dueToday = S.appts.filter(
    (a) => a.date === day && a.status === "Booked",
  ).length;
  const todays = useMemo(
    () => S.visits.filter((v) => v.day === day),
    [S.visits, day],
  );
  const rows = useMemo(
    () =>
      todays
        .filter(
          (v) =>
            (doc === "all" || v.doc === doc) &&
            (status === "all" ||
              (status === "active"
                ? v.status !== "Completed"
                : v.status === "Completed")),
        )
        .sort(
          (a, b) =>
            STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
            a.token - b.token,
        ),
    [todays, doc, status],
  );

  const waiting = todays.filter((v) => v.status === "Waiting");
  const inRoom = todays.filter((v) => v.status === "In consultation");
  const completed = todays.filter((v) => v.status === "Completed");
  // Wait = token issued until called in; still-waiting patients count up to now.
  const waits = todays
    .filter((v) => v.calledT || v.status === "Waiting")
    .map((v) => (v.calledT ?? now) - v.t);
  const avgWait = waits.length
    ? Math.round(waits.reduce((a, b) => a + b, 0) / waits.length / 60000)
    : 0;
  const longest = waiting.length
    ? Math.max(...waiting.map((v) => now - v.t))
    : 0;

  const callIn = (v: Visit) => {
    const p = patientOf(S, v.pid);
    const d = doctorOf(S, v.doc);
    update(
      `Token ${v.token} · ${p.name} called in to ${d?.room || "OPD"}`,
      (draft) => {
        const x = draft.visits.find((y) => y.id === v.id);
        if (x)
          Object.assign(x, { status: "In consultation", calledT: Date.now() });
      },
    );
  };

  const consultVisit = consultId
    ? S.visits.find((v) => v.id === consultId)
    : undefined;
  const rxVisit = rxId ? S.visits.find((v) => v.id === rxId) : undefined;

  return (
    <Page
      title="OPD queue"
      subtitle={`Today's tokens across ${S.doctors.length} consultants · live waiting times`}
      actions={
        <Button
          label="New visit"
          variant="primary"
          onClick={() => {
            setCheckIn(undefined);
            setIsNewOpen(true);
          }}
        />
      }
    >
      <Grid columns={{ minWidth: 180 }} gap={4}>
        <Stat
          label="Waiting"
          value={waiting.length}
          note={
            waiting.length
              ? `Longest ${sinceText(now - longest, now)}`
              : "Nobody waiting"
          }
        />
        <Stat
          label="In consultation"
          value={inRoom.length}
          note={`${new Set(inRoom.map((v) => v.doc)).size} of ${S.doctors.length} rooms busy`}
        />
        <Stat
          label="Completed today"
          value={completed.length}
          note={`${todays.length} tokens issued`}
        />
        <Stat
          label="Average wait"
          value={`${avgWait} min`}
          note="Token to call-in, today"
        />
      </Grid>

      <TabList value={view} onChange={setView} hasDivider>
        <Tab
          value="queue"
          label={`Queue (${todays.filter((v) => v.status !== "Completed").length})`}
        />
        <Tab value="appts" label={`Appointments (${dueToday} due today)`} />
      </TabList>

      {view === "appts" ? (
        <Appointments
          onCheckIn={(a) => {
            setCheckIn(a);
            setIsNewOpen(true);
          }}
        />
      ) : (
        <>
          <Toolbar
            label="Queue filters"
            startContent={
              <Selector
                label="Doctor"
                isLabelHidden
                width={300}
                value={doc}
                onChange={(v) => v && setDoc(v)}
                options={[
                  { value: "all", label: `All doctors (${todays.length})` },
                  ...S.doctors.map((d) => {
                    const n = todays.filter((v) => v.doc === d.id);
                    return {
                      value: d.id,
                      label: `${d.name} (${n.length})`,
                      description: `${d.dept} · ${d.room} · ${n.filter((v) => v.status === "Waiting").length} waiting`,
                    };
                  }),
                ]}
              />
            }
            endContent={
              <SegmentedControl
                label="Filter by status"
                value={status}
                onChange={setStatus}
              >
                <SegmentedControlItem value="active" label="In queue" />
                <SegmentedControlItem value="Completed" label="Completed" />
                <SegmentedControlItem value="all" label="All" />
              </SegmentedControl>
            }
          />

          <Table
            idKey="id"
            data={rows}
            hasHover
            emptyState={
              <EmptyState
                title={
                  status === "active" ? "Queue is clear" : "No visits here yet"
                }
                description={
                  status === "active"
                    ? "Everyone has been seen. Add a walk-in with New visit."
                    : "Completed consultations show up here."
                }
                isCompact
                actions={
                  <Button
                    label="New visit"
                    onClick={() => setIsNewOpen(true)}
                  />
                }
              />
            }
            columns={[
              {
                key: "token",
                header: "Token",
                renderCell: (v) => (
                  <Text
                    weight="semibold"
                    hasTabularNumbers
                  >{`#${v.token}`}</Text>
                ),
              },
              { key: "t", header: "Time", renderCell: (v) => fmtTime(v.t) },
              {
                key: "pid",
                header: "Patient",
                renderCell: (v) => {
                  const p = patientOf(S, v.pid);
                  return (
                    <VStack gap={0} hAlign="start">
                      <PatientLink id={p.id} name={p.name} />
                      <Text
                        type="supporting"
                        color="secondary"
                      >{`${p.age} y · ${p.sex} · ${p.id}`}</Text>
                    </VStack>
                  );
                },
              },
              {
                key: "doc",
                header: "Doctor",
                renderCell: (v) => drSurname(doctorOf(S, v.doc)?.name),
              },
              {
                key: "type",
                header: "Visit",
                renderCell: (v) => (
                  <Token
                    label={v.type}
                    size="sm"
                    color={v.type === "New" ? "default" : "purple"}
                  />
                ),
              },
              { key: "complaint", header: "Complaint" },
              {
                key: "status",
                header: "Status",
                renderCell: (v) => (
                  <Token
                    label={v.status}
                    size="sm"
                    color={visitColor(v.status)}
                  />
                ),
              },
              {
                key: "wait",
                header: "Waiting",
                renderCell: (v) =>
                  v.status === "Waiting" ? (
                    <Text
                      hasTabularNumbers
                      color={now - v.t > 45 * 60000 ? "accent" : "primary"}
                    >
                      {sinceText(v.t, now)}
                    </Text>
                  ) : v.status === "In consultation" ? (
                    <Text
                      type="supporting"
                      color="secondary"
                      hasTabularNumbers
                    >{`In room ${sinceText(v.calledT ?? v.t, now)}`}</Text>
                  ) : (
                    <Text type="supporting" color="secondary">
                      {v.rxStatus ? `Rx ${v.rxStatus.toLowerCase()}` : "Done"}
                    </Text>
                  ),
              },
              {
                key: "act",
                header: "Action",
                align: "end",
                renderCell: (v) =>
                  v.status === "Waiting" ? (
                    <Button
                      label="Call in"
                      size="sm"
                      onClick={() => callIn(v)}
                    />
                  ) : v.status === "In consultation" ? (
                    <Button
                      label="Consult"
                      size="sm"
                      variant="primary"
                      onClick={() => setConsultId(v.id)}
                    />
                  ) : (
                    <Button
                      label="View Rx"
                      size="sm"
                      variant="ghost"
                      onClick={() => setRxId(v.id)}
                    />
                  ),
              },
            ]}
          />
        </>
      )}

      <NewVisitDialog
        key={checkIn?.id ?? "walk-in"}
        isOpen={isNewOpen}
        appt={checkIn}
        onOpenChange={(o) => {
          setIsNewOpen(o);
          if (!o) setCheckIn(undefined);
        }}
      />
      {consultVisit ? (
        <ConsultDialog
          key={consultVisit.id}
          visit={consultVisit}
          onClose={() => setConsultId(null)}
          onSaved={() => {
            setConsultId(null);
          }}
        />
      ) : null}
      {rxVisit ? (
        <RxDialog
          key={rxVisit.id}
          visit={rxVisit}
          onClose={() => setRxId(null)}
        />
      ) : null}
    </Page>
  );
}
