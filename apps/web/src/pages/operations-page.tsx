import { StatePanel } from "@the-office-on-rent/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, DoorOpen, Megaphone, TicketCheck, Wrench } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../auth/auth-context.js";
import { apiGet, apiPost } from "../services/api-client.js";

type OperationsMode = "admin" | "reception" | "tenant";

type Ticket = {
  id: string;
  title: string;
  category: string;
  priority: string;
  status: string;
  slaDueAt?: string;
  internalNotes?: unknown[];
  resolutionSummary?: string;
};

type Visitor = {
  id: string;
  visitorName: string;
  hostEmployeeName: string;
  visitStartAt: string;
  approvalStatus: string;
  checkedInAt?: string;
  checkedOutAt?: string;
};

type MeetingRoom = {
  id: string;
  name: string;
  capacity: number;
  hourlyPricePaise: number;
};

type MeetingBooking = {
  id: string;
  title: string;
  startAt: string;
  endAt: string;
  status: string;
  chargePaise: number;
};

type Announcement = {
  id: string;
  title: string;
  body: string;
  audience: string;
  visibleFrom: string;
};

function rupees(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value / 100);
}

export function OperationsPage({ mode }: { mode: OperationsMode }) {
  const auth = useAuth();
  const client = useQueryClient();
  const token = auth.accessToken ?? undefined;
  const [message, setMessage] = useState<string | null>(null);

  const ticketsQuery = useQuery({
    queryKey: ["operations-tickets", mode],
    queryFn: () => apiGet<Ticket[]>("/api/operations/tickets", token),
  });
  const visitorsQuery = useQuery({
    queryKey: ["operations-visitors", mode],
    queryFn: () => apiGet<Visitor[]>("/api/operations/visitors", token),
  });
  const roomsQuery = useQuery({
    queryKey: ["operations-rooms", mode],
    queryFn: () => apiGet<MeetingRoom[]>("/api/operations/meeting-rooms", token),
  });
  const bookingsQuery = useQuery({
    queryKey: ["operations-bookings", mode],
    queryFn: () => apiGet<MeetingBooking[]>("/api/operations/meeting-bookings", token),
  });
  const announcementsQuery = useQuery({
    queryKey: ["operations-announcements", mode],
    queryFn: () => apiGet<Announcement[]>("/api/operations/announcements", token),
  });

  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["operations-tickets", mode] }),
      client.invalidateQueries({ queryKey: ["operations-visitors", mode] }),
      client.invalidateQueries({ queryKey: ["operations-rooms", mode] }),
      client.invalidateQueries({ queryKey: ["operations-bookings", mode] }),
      client.invalidateQueries({ queryKey: ["operations-announcements", mode] }),
    ]);
  };

  const createTicket = useMutation({
    mutationFn: () =>
      apiPost(
        "/api/operations/tickets",
        {
          category: "Maintenance",
          priority: "MEDIUM",
          title: "Air conditioning check",
          description: "Please inspect the meeting area AC.",
        },
        token,
      ),
    onSuccess: () => {
      setMessage("Ticket created.");
      void refresh();
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : "Ticket failed"),
  });

  const createVisitor = useMutation({
    mutationFn: () =>
      apiPost(
        "/api/operations/visitors",
        {
          locationId: localStorage.getItem("tor:lastLocationId") ?? "64f000000000000000000001",
          hostEmployeeName: "Tenant host",
          visitStartAt: new Date(Date.now() + 86_400_000).toISOString(),
          visitorName: "Guest Visitor",
          visitorEmail: "guest@example.com",
          visitorPhone: "+919811111111",
          purpose: "Business meeting",
        },
        token,
      ),
    onSuccess: () => {
      setMessage("Visitor request created.");
      void refresh();
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : "Visitor failed"),
  });

  const createBooking = useMutation({
    mutationFn: () => {
      const room = roomsQuery.data?.[0];
      if (!room) throw new Error("Create a meeting room before booking.");
      const startAt = new Date(Date.now() + 2 * 86_400_000);
      const endAt = new Date(startAt.getTime() + 60 * 60_000);
      return apiPost(
        "/api/operations/meeting-bookings",
        {
          meetingRoomId: room.id,
          title: "Project sync",
          startAt: startAt.toISOString(),
          endAt: endAt.toISOString(),
          attendeeCount: Math.min(4, room.capacity),
          billable: true,
        },
        token,
      );
    },
    onSuccess: () => {
      setMessage("Meeting room booking requested.");
      void refresh();
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : "Booking failed"),
  });

  const createAnnouncement = useMutation({
    mutationFn: () =>
      apiPost(
        "/api/operations/announcements",
        {
          audience: "OPERATOR_WIDE",
          title: "Scheduled maintenance",
          body: "Common area maintenance is scheduled this weekend.",
          visibleFrom: new Date().toISOString(),
          published: true,
        },
        token,
      ),
    onSuccess: () => {
      setMessage("Announcement published.");
      void refresh();
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : "Announcement failed"),
  });

  const title =
    mode === "tenant"
      ? "Tenant Operations"
      : mode === "reception"
        ? "Reception Desk"
        : "Operations";

  if (
    ticketsQuery.isLoading ||
    visitorsQuery.isLoading ||
    roomsQuery.isLoading ||
    bookingsQuery.isLoading ||
    announcementsQuery.isLoading
  ) {
    return <StatePanel title="Loading operations" description="Fetching operational records." />;
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-950">{title}</h1>
        <p className="text-sm text-slate-600">
          Support, visitors, meeting rooms and announcements.
        </p>
      </div>

      {message ? <StatePanel title="Operation update" description={message} /> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <QuickAction icon={TicketCheck} label="New ticket" onClick={() => createTicket.mutate()} />
        <QuickAction
          icon={DoorOpen}
          label="Visitor request"
          onClick={() => createVisitor.mutate()}
        />
        <QuickAction
          icon={CalendarDays}
          label="Book meeting room"
          onClick={() => createBooking.mutate()}
        />
        {mode !== "tenant" ? (
          <QuickAction
            icon={Megaphone}
            label="Publish announcement"
            onClick={() => createAnnouncement.mutate()}
          />
        ) : null}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Support tickets" icon={Wrench}>
          <Rows
            empty="No tickets yet."
            rows={(ticketsQuery.data ?? []).map((ticket) => ({
              id: ticket.id,
              title: ticket.title,
              meta: `${ticket.category} / ${ticket.priority} / ${ticket.status}`,
              detail:
                ticket.resolutionSummary ??
                `SLA ${ticket.slaDueAt ? new Date(ticket.slaDueAt).toLocaleString() : "not set"}`,
            }))}
          />
        </Panel>

        <Panel title="Daily visitors" icon={DoorOpen}>
          <Rows
            empty="No visitors scheduled."
            rows={(visitorsQuery.data ?? []).map((visitor) => ({
              id: visitor.id,
              title: visitor.visitorName,
              meta: `${visitor.hostEmployeeName} / ${visitor.approvalStatus}`,
              detail: new Date(visitor.visitStartAt).toLocaleString(),
            }))}
          />
        </Panel>

        <Panel title="Meeting rooms" icon={CalendarDays}>
          <Rows
            empty="No meeting rooms configured."
            rows={(roomsQuery.data ?? []).map((room) => ({
              id: room.id,
              title: room.name,
              meta: `${room.capacity} seats`,
              detail: `${rupees(room.hourlyPricePaise)} per hour`,
            }))}
          />
        </Panel>

        <Panel title="Meeting bookings" icon={CalendarDays}>
          <Rows
            empty="No bookings yet."
            rows={(bookingsQuery.data ?? []).map((booking) => ({
              id: booking.id,
              title: booking.title,
              meta: booking.status,
              detail: `${new Date(booking.startAt).toLocaleString()} / ${rupees(booking.chargePaise)}`,
            }))}
          />
        </Panel>
      </div>

      <Panel title="Announcements" icon={Megaphone}>
        <Rows
          empty="No active announcements."
          rows={(announcementsQuery.data ?? []).map((announcement) => ({
            id: announcement.id,
            title: announcement.title,
            meta: announcement.audience,
            detail: announcement.body,
          }))}
        />
      </Panel>
    </section>
  );
}

function QuickAction({
  icon: Icon,
  label,
  onClick,
}: {
  icon: typeof TicketCheck;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-4 text-left text-sm font-semibold text-slate-800"
    >
      <Icon className="h-5 w-5 text-slate-500" />
      {label}
    </button>
  );
}

function Panel({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: typeof TicketCheck;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-950">
        <Icon className="h-4 w-4 text-slate-500" />
        {title}
      </h2>
      {children}
    </div>
  );
}

function Rows({
  rows,
  empty,
}: {
  rows: Array<{ id: string; title: string; meta: string; detail: string }>;
  empty: string;
}) {
  if (rows.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-slate-200 p-4 text-sm text-slate-500">
        {empty}
      </p>
    );
  }
  return (
    <div className="grid gap-2">
      {rows.map((row) => (
        <div key={row.id} className="rounded-md border border-slate-200 p-3 text-sm">
          <p className="font-semibold text-slate-900">{row.title}</p>
          <p className="text-xs text-slate-500">{row.meta}</p>
          <p className="mt-1 text-slate-600">{row.detail}</p>
        </div>
      ))}
    </div>
  );
}
