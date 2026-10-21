import { clerkClient, getAuth } from "@clerk/express";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response } from "express";
import {
  db,
  adminAuditLogsTable,
  categoriesTable,
  clientCategoriesTable,
  notificationsTable,
  pendingUploadsTable,
  profilesTable,
  proposalsTable,
  reviewsTable,
  servicesTable,
  technicianCategoriesTable,
  ticketEventsTable,
  ticketAttachmentsTable,
  ticketsTable,
} from "@workspace/db";
import {
  AddTicketAttachmentBody,
  AddTicketAttachmentParams,
  AddTicketAttachmentResponse,
  ListAdminUsersResponse,
  AcceptProposalParams,
  AcceptProposalResponse,
  CancelTicketBody,
  CancelTicketParams,
  CancelTicketResponse,
  CompleteServiceBody,
  CompleteServiceParams,
  CompleteServiceResponse,
  CreateProposalBody,
  CreateProposalParams,
  CreateProposalResponse,
  CreateTicketBody,
  CreateTicketResponse,
  GetAdminOverviewResponse,
  GetDashboardResponse,
  GetMyProfileResponse,
  GetServiceParams,
  GetServiceResponse,
  GetTicketParams,
  GetTicketResponse,
  ListAvailableTicketsResponse,
  ListCategoriesResponse,
  ListMyProposalsResponse,
  ListNotificationsResponse,
  ListTicketProposalsParams,
  ListTicketProposalsResponse,
  ListTicketAttachmentsParams,
  ListTicketAttachmentsResponse,
  ListTicketHistoryParams,
  ListTicketHistoryResponse,
  ListTicketsQueryParams,
  ListTicketsResponse,
  MarkNotificationReadParams,
  MarkNotificationReadResponse,
  ReviewServiceBody,
  ReviewServiceParams,
  ReviewServiceResponse,
  RequestUploadUrlBody,
  RequestUploadUrlResponse,
  SaveMyProfileBody,
  SaveMyProfileResponse,
  StartServiceParams,
  StartServiceResponse,
  UpdateProposalBody,
  UpdateProposalParams,
  UpdateProposalResponse,
  UpdateAdminUserStatusBody,
  UpdateAdminUserStatusParams,
  UpdateAdminUserStatusResponse,
} from "@workspace/api-zod";
import { createPrivateUploadUrl, getPrivateObjectFile } from "../lib/objectStorage";

const router: IRouter = Router();
type AuthedRequest = Request & { meetiUserId?: string };

const requireAuth = (req: Request, res: Response, next: () => void): void => {
  const userId = getAuth(req).userId;
  if (!userId) {
    res.status(401).json({ error: "Entre na sua conta para continuar." });
    return;
  }
  (req as AuthedRequest).meetiUserId = userId;
  next();
};

const profileFor = async (clerkUserId: string) => {
  const [profile] = await db
    .select()
    .from(profilesTable)
    .where(eq(profilesTable.clerkUserId, clerkUserId))
    .limit(1);
  return profile;
};

const activeProfileFor = async (req: Request, res: Response) => {
  const userId = (req as AuthedRequest).meetiUserId;
  if (!userId) {
    res.status(401).json({ error: "Entre na sua conta para continuar." });
    return undefined;
  }
  const profile = await profileFor(userId);
  if (!profile) {
    res.status(409).json({ error: "Complete seu perfil para continuar." });
    return undefined;
  }
  if (profile.status !== "active") {
    res.status(403).json({ error: "Sua conta está suspensa ou bloqueada." });
    return undefined;
  }
  return profile;
};

const isCpfValid = (value: string): boolean => {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 11 || /^(\d)\1+$/.test(digits)) return false;
  const calc = (length: number) => {
    let sum = 0;
    for (let i = 0; i < length; i += 1) {
      sum += Number(digits[i]) * (length + 1 - i);
    }
    const remainder = (sum * 10) % 11;
    return remainder === 10 ? 0 : remainder;
  };
  return calc(9) === Number(digits[9]) && calc(10) === Number(digits[10]);
};

const isCnpjValid = (value: string): boolean => {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 14 || /^(\d)\1+$/.test(digits)) return false;
  const calc = (length: number) => {
    const weights =
      length === 12
        ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
        : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let sum = 0;
    for (let i = 0; i < length; i += 1) {
      sum += Number(digits[i]) * weights[i];
    }
    const remainder = sum % 11;
    return remainder < 2 ? 0 : 11 - remainder;
  };
  return calc(12) === Number(digits[12]) && calc(13) === Number(digits[13]);
};

const listCategoryIds = async (profileId: number): Promise<number[]> => {
  const rows = await db
    .select({ categoryId: technicianCategoriesTable.categoryId })
    .from(technicianCategoriesTable)
    .where(eq(technicianCategoriesTable.technicianId, profileId));
  return rows.map((row) => row.categoryId);
};

const listClientCategoryIds = async (profileId: number): Promise<number[]> => {
  const rows = await db
    .select({ categoryId: clientCategoriesTable.categoryId })
    .from(clientCategoriesTable)
    .where(eq(clientCategoriesTable.clientId, profileId));
  return rows.map((row) => row.categoryId);
};

const mapProfile = async (profile: typeof profilesTable.$inferSelect) => {
  const categoryIds =
    profile.role === "technician"
      ? await listCategoryIds(profile.id)
      : profile.role === "client"
        ? await listClientCategoryIds(profile.id)
        : [];
  const [rating] =
    profile.role === "technician"
      ? await db
          .select({
            average: sql<number>`round(avg(${reviewsTable.rating})::numeric, 1)`,
            count: sql<number>`count(${reviewsTable.id})::int`,
          })
          .from(reviewsTable)
          .where(eq(reviewsTable.technicianId, profile.id))
      : [{ average: null, count: 0 }];
  const [completed] =
    profile.role === "technician"
      ? await db
          .select({ count: sql<number>`count(*)::int` })
          .from(servicesTable)
          .where(
            and(
              eq(servicesTable.technicianId, profile.id),
              eq(servicesTable.status, "completed"),
            ),
          )
      : [{ count: 0 }];
  return GetMyProfileResponse.parse({
    ...profile,
    categoryIds,
    ratingAverage:
      rating.average === null || rating.average === undefined
        ? null
        : Number(rating.average),
    completedServices: Number(completed.count ?? 0),
  });
};

const event = async (
  ticketId: number,
  actorId: number | null,
  eventType: string,
  fromStatus: string | null,
  toStatus: string | null,
  detail: string | null = null,
) => {
  await db.insert(ticketEventsTable).values({
    ticketId,
    actorId,
    eventType,
    fromStatus,
    toStatus,
    detail,
  });
};

const notify = async (
  userId: number,
  kind: string,
  title: string,
  message: string,
  ticketId: number | null,
) => {
  await db.insert(notificationsTable).values({
    userId,
    kind,
    title,
    message,
    ticketId,
  });
};

const canViewAssignedTicket = async (
  profile: typeof profilesTable.$inferSelect,
  ticketId: number,
) => {
  if (profile.role === "admin") return true;
  const [ticket] = await db
    .select()
    .from(ticketsTable)
    .where(eq(ticketsTable.id, ticketId))
    .limit(1);
  if (!ticket) return false;
  if (profile.role === "client") return ticket.clientId === profile.id;
  const [service] = await db
    .select({ id: servicesTable.id })
    .from(servicesTable)
    .where(
      and(
        eq(servicesTable.ticketId, ticketId),
        eq(servicesTable.technicianId, profile.id),
      ),
    )
    .limit(1);
  return Boolean(service);
};

const canReadTicketHistory = async (
  profile: typeof profilesTable.$inferSelect,
  ticketId: number,
) => {
  if (await canViewAssignedTicket(profile, ticketId)) return true;
  if (profile.role !== "technician") return false;
  const [ticket] = await db
    .select()
    .from(ticketsTable)
    .where(eq(ticketsTable.id, ticketId))
    .limit(1);
  if (!ticket) return false;
  const [proposal] = await db
    .select({ id: proposalsTable.id })
    .from(proposalsTable)
    .where(
      and(
        eq(proposalsTable.ticketId, ticketId),
        eq(proposalsTable.technicianId, profile.id),
      ),
    )
    .limit(1);
  if (proposal) return true;
  return (
    ["open", "awaiting_choice"].includes(ticket.status) &&
    (await isCompatible(profile.id, ticket))
  );
};

const ticketRows = async (ticketIds?: number[]) => {
  const query = db
    .select({
      ticket: ticketsTable,
      clientName: profilesTable.fullName,
      categoryName: categoriesTable.name,
      proposalCount: sql<number>`count(${proposalsTable.id})::int`,
    })
    .from(ticketsTable)
    .innerJoin(profilesTable, eq(ticketsTable.clientId, profilesTable.id))
    .innerJoin(categoriesTable, eq(ticketsTable.categoryId, categoriesTable.id))
    .leftJoin(proposalsTable, eq(proposalsTable.ticketId, ticketsTable.id))
    .groupBy(ticketsTable.id, profilesTable.fullName, categoriesTable.name)
    .orderBy(desc(ticketsTable.createdAt));
  const rows = ticketIds
    ? await query.where(inArray(ticketsTable.id, ticketIds))
    : await query;
  return rows.map((row) => ({
    ...row.ticket,
    clientName: row.clientName,
    categoryName: row.categoryName,
    proposalCount: Number(row.proposalCount),
  }));
};

const proposalRows = async (ticketId: number, onlyPending = false) => {
  const conditions = [eq(proposalsTable.ticketId, ticketId)];
  if (onlyPending) conditions.push(eq(proposalsTable.status, "pending"));
  const rows = await db
    .select({
      proposal: proposalsTable,
      technicianName: profilesTable.fullName,
      professionalBio: profilesTable.professionalBio,
      completedServices: sql<number>`count(distinct ${servicesTable.id})::int`,
      ratingAverage: sql<number | null>`round(avg(${reviewsTable.rating})::numeric, 1)`,
    })
    .from(proposalsTable)
    .innerJoin(
      profilesTable,
      eq(proposalsTable.technicianId, profilesTable.id),
    )
    .leftJoin(
      servicesTable,
      and(
        eq(servicesTable.technicianId, profilesTable.id),
        eq(servicesTable.status, "completed"),
      ),
    )
    .leftJoin(reviewsTable, eq(reviewsTable.technicianId, profilesTable.id))
    .where(and(...conditions))
    .groupBy(proposalsTable.id, profilesTable.id)
    .orderBy(desc(proposalsTable.createdAt));
  const output = [];
  for (const row of rows) {
    const specialties = await db
      .select({ name: categoriesTable.name })
      .from(technicianCategoriesTable)
      .innerJoin(
        categoriesTable,
        eq(technicianCategoriesTable.categoryId, categoriesTable.id),
      )
      .where(eq(technicianCategoriesTable.technicianId, row.proposal.technicianId));
    output.push({
      ...row.proposal,
      technicianName: row.technicianName,
      professionalBio: row.professionalBio,
      specialties: specialties.map((item) => item.name),
      completedServices: Number(row.completedServices),
      ratingAverage:
        row.ratingAverage === null ? null : Number(row.ratingAverage),
    });
  }
  return output;
};

const isCompatible = async (
  technicianId: number,
  ticket: typeof ticketsTable.$inferSelect,
) => {
  const technician = await profileFor(
    (
      await db
        .select({ clerkUserId: profilesTable.clerkUserId })
        .from(profilesTable)
        .where(eq(profilesTable.id, technicianId))
        .limit(1)
    )[0]?.clerkUserId ?? "",
  );
  if (!technician || technician.role !== "technician" || !technician.available) {
    return false;
  }
  if (!technician.modalities.includes(ticket.modality)) return false;
  const categories = await listCategoryIds(technician.id);
  if (!categories.includes(ticket.categoryId)) return false;
  if (
    ticket.modality === "onsite" &&
    technician.serviceRegion &&
    ticket.serviceAddress
  ) {
    const region = technician.serviceRegion.toLowerCase();
    const address = ticket.serviceAddress.toLowerCase();
    if (!region.split(/[,\s]+/).some((part) => part.length > 2 && address.includes(part))) {
      return false;
    }
  }
  return true;
};

router.get("/categories", async (_req, res): Promise<void> => {
  const rows = await db
    .select({
      id: categoriesTable.id,
      name: categoriesTable.name,
      slug: categoriesTable.slug,
      description: categoriesTable.description,
    })
    .from(categoriesTable)
    .where(eq(categoriesTable.active, true))
    .orderBy(categoriesTable.sortOrder, categoriesTable.name);
  res.json(ListCategoriesResponse.parse(rows));
});

router.get("/me", requireAuth, async (req, res): Promise<void> => {
  const profile = await profileFor((req as AuthedRequest).meetiUserId!);
  if (!profile) {
    res.status(404).json({ error: "Perfil MEETI ainda não configurado." });
    return;
  }
  res.json(await mapProfile(profile));
});

router.put("/me", requireAuth, async (req, res): Promise<void> => {
  const parsed = SaveMyProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const clerkUserId = (req as AuthedRequest).meetiUserId!;
  const current = await profileFor(clerkUserId);
  if (current && current.role === "admin") {
    res.status(403).json({ error: "O perfil administrativo não pode ser alterado aqui." });
    return;
  }
  const input = parsed.data;
  const clerkUser = await clerkClient.users.getUser(clerkUserId);
  const emailAddress = clerkUser.emailAddresses.find(
    (item) => item.id === clerkUser.primaryEmailAddressId,
  );
  const email =
    emailAddress?.verification?.status === "verified"
      ? emailAddress.emailAddress.toLowerCase().trim()
      : undefined;
  if (!email) {
    res.status(400).json({
      error: "Confirme seu e-mail na conta antes de concluir o cadastro.",
    });
    return;
  }
  const configuredAdmins = new Set(
    (process.env.MEETI_ADMIN_EMAILS ?? "")
      .split(",")
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean),
  );
  const role = configuredAdmins.has(email) ? "admin" : input.role;
  if (current && current.role !== role) {
    res.status(409).json({ error: "O tipo de perfil não pode ser alterado após o cadastro." });
    return;
  }
  if (role === "technician") {
    if (
      !input.phone?.trim() ||
      !input.professionalBio?.trim() ||
      !input.serviceRegion?.trim() ||
      input.modalities.length === 0 ||
      input.categoryIds.length === 0
    ) {
      res.status(400).json({
        error: "Técnicos precisam informar telefone, apresentação, região, modalidade e especialidades.",
      });
      return;
    }
  } else if (role === "client") {
    if (!input.customerType || !input.document || !input.phone?.trim()) {
      res.status(400).json({
        error: "Clientes precisam informar telefone, tipo de pessoa e documento.",
      });
      return;
    }
    const validDocument =
      input.customerType === "individual"
        ? isCpfValid(input.document)
        : isCnpjValid(input.document);
    if (!validDocument) {
      res.status(400).json({ error: "CPF ou CNPJ inválido." });
      return;
    }
    if (input.customerType === "company" && !input.companyName?.trim()) {
      res.status(400).json({ error: "Informe a razão social da empresa." });
      return;
    }
  }
  const validCategoryIds = input.categoryIds.length
    ? await db
        .select({ id: categoriesTable.id })
        .from(categoriesTable)
        .where(inArray(categoriesTable.id, input.categoryIds))
    : [];
  if (validCategoryIds.length !== input.categoryIds.length) {
    res.status(400).json({ error: "Uma ou mais especialidades são inválidas." });
    return;
  }
  try {
    const saved = await db.transaction(async (tx) => {
      let profile: typeof profilesTable.$inferSelect;
      if (current) {
        const [updated] = await tx
          .update(profilesTable)
          .set({
            email,
            role,
            fullName: input.fullName.trim(),
            phone: input.phone?.trim() || null,
            customerType: role === "client" ? input.customerType : null,
            companyName: role === "client" ? input.companyName?.trim() || null : null,
            document: role === "client" ? input.document?.replace(/\D/g, "") || null : null,
            professionalBio: role === "technician" ? input.professionalBio?.trim() || null : null,
            serviceRegion: role === "technician" ? input.serviceRegion?.trim() || null : null,
            modalities: role === "technician" ? input.modalities : [],
            available: role === "technician" ? input.available : false,
          })
          .where(eq(profilesTable.id, current.id))
          .returning();
        profile = updated;
      } else {
        const [inserted] = await tx
          .insert(profilesTable)
          .values({
            clerkUserId,
            email,
            role,
            fullName: input.fullName.trim(),
            phone: input.phone?.trim() || null,
            customerType: role === "client" ? input.customerType : null,
            companyName: role === "client" ? input.companyName?.trim() || null : null,
            document: role === "client" ? input.document?.replace(/\D/g, "") || null : null,
            professionalBio: role === "technician" ? input.professionalBio?.trim() || null : null,
            serviceRegion: role === "technician" ? input.serviceRegion?.trim() || null : null,
            modalities: role === "technician" ? input.modalities : [],
            available: role === "technician" ? input.available : false,
          })
          .returning();
        profile = inserted;
      }
      if (role === "technician") {
        await tx
          .delete(technicianCategoriesTable)
          .where(eq(technicianCategoriesTable.technicianId, profile.id));
        await tx
          .delete(clientCategoriesTable)
          .where(eq(clientCategoriesTable.clientId, profile.id));
        if (input.categoryIds.length) {
          await tx.insert(technicianCategoriesTable).values(
            input.categoryIds.map((categoryId) => ({
              technicianId: profile.id,
              categoryId,
            })),
          );
        }
      } else if (role === "client") {
        await tx
          .delete(clientCategoriesTable)
          .where(eq(clientCategoriesTable.clientId, profile.id));
        if (input.categoryIds.length) {
          await tx.insert(clientCategoriesTable).values(
            input.categoryIds.map((categoryId) => ({
              clientId: profile.id,
              categoryId,
            })),
          );
        }
      } else {
        await tx
          .delete(technicianCategoriesTable)
          .where(eq(technicianCategoriesTable.technicianId, profile.id));
        await tx
          .delete(clientCategoriesTable)
          .where(eq(clientCategoriesTable.clientId, profile.id));
      }
      return profile;
    });
    res.json(await mapProfile(saved));
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      res.status(409).json({ error: "Este e-mail ou documento já está cadastrado." });
      return;
    }
    throw error;
  }
});

router.get("/dashboard", requireAuth, async (req, res): Promise<void> => {
  const profile = await activeProfileFor(req, res);
  if (!profile) return;
  let summary;
  if (profile.role === "client") {
    const [row] = await db
      .select({
        openTickets: sql<number>`count(*) filter (where ${ticketsTable.status} = 'open')::int`,
        waitingForChoice: sql<number>`count(*) filter (where ${ticketsTable.status} = 'awaiting_choice')::int`,
      })
      .from(ticketsTable)
      .where(eq(ticketsTable.clientId, profile.id));
    const [serviceCounts] = await db
      .select({
        activeServices: sql<number>`count(*) filter (where ${servicesTable.status} in ('accepted','in_service'))::int`,
        completedServices: sql<number>`count(*) filter (where ${servicesTable.status} = 'completed')::int`,
      })
      .from(servicesTable)
      .where(eq(servicesTable.clientId, profile.id));
    summary = {
      role: profile.role,
      openTickets: Number(row.openTickets),
      waitingForChoice: Number(row.waitingForChoice),
      pendingProposals: 0,
      activeServices: Number(serviceCounts.activeServices),
      completedServices: Number(serviceCounts.completedServices),
      newProposals: 0,
    };
  } else if (profile.role === "technician") {
    const [row] = await db
      .select({
        pendingProposals: sql<number>`count(*) filter (where ${proposalsTable.status} = 'pending')::int`,
      })
      .from(proposalsTable)
      .where(eq(proposalsTable.technicianId, profile.id));
    const [serviceCounts] = await db
      .select({
        activeServices: sql<number>`count(*) filter (where ${servicesTable.status} in ('accepted','in_service'))::int`,
        completedServices: sql<number>`count(*) filter (where ${servicesTable.status} = 'completed')::int`,
      })
      .from(servicesTable)
      .where(eq(servicesTable.technicianId, profile.id));
    summary = {
      role: profile.role,
      openTickets: 0,
      waitingForChoice: 0,
      pendingProposals: Number(row.pendingProposals),
      activeServices: Number(serviceCounts.activeServices),
      completedServices: Number(serviceCounts.completedServices),
      newProposals: 0,
    };
  } else {
    const [counts] = await db
      .select({
        openTickets: sql<number>`count(*) filter (where ${ticketsTable.status} = 'open')::int`,
        waitingForChoice: sql<number>`count(*) filter (where ${ticketsTable.status} = 'awaiting_choice')::int`,
      })
      .from(ticketsTable);
    summary = {
      role: profile.role,
      openTickets: Number(counts.openTickets),
      waitingForChoice: Number(counts.waitingForChoice),
      pendingProposals: 0,
      activeServices: 0,
      completedServices: 0,
      newProposals: 0,
    };
  }
  res.json(GetDashboardResponse.parse(summary));
});

router.get("/tickets", requireAuth, async (req, res): Promise<void> => {
  const profile = await activeProfileFor(req, res);
  if (!profile) return;
  const params = ListTicketsQueryParams.safeParse(req.query);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  let rows;
  if (profile.role === "client" || profile.role === "admin") {
    rows = await ticketRows();
    if (profile.role === "client") {
      rows = rows.filter((ticket) => ticket.clientId === profile.id);
    }
  } else {
    const proposalRowsForTech = await db
      .select({ ticketId: proposalsTable.ticketId })
      .from(proposalsTable)
      .where(eq(proposalsTable.technicianId, profile.id));
    const relevantTicketIds = proposalRowsForTech.map((item) => item.ticketId);
    const openTickets = await ticketRows();
    rows = openTickets.filter(
      (ticket) =>
        relevantTicketIds.includes(ticket.id) ||
        ["accepted", "in_service", "completed"].includes(ticket.status),
    );
    const ownServices = await db
      .select({ ticketId: servicesTable.ticketId })
      .from(servicesTable)
      .where(eq(servicesTable.technicianId, profile.id));
    const ownIds = new Set(ownServices.map((item) => item.ticketId));
    rows = rows.filter((ticket) => ownIds.has(ticket.id) || relevantTicketIds.includes(ticket.id));
  }
  if (params.data.status) rows = rows.filter((ticket) => ticket.status === params.data.status);
  if (params.data.categoryId) {
    rows = rows.filter((ticket) => ticket.categoryId === params.data.categoryId);
  }
  res.json(ListTicketsResponse.parse(rows));
});

router.get("/tickets/available", requireAuth, async (req, res): Promise<void> => {
  const profile = await activeProfileFor(req, res);
  if (!profile) return;
  if (profile.role !== "technician") {
    res.status(403).json({ error: "Somente técnicos podem consultar chamados disponíveis." });
    return;
  }
  const categoryIds = await listCategoryIds(profile.id);
  if (!profile.available || categoryIds.length === 0) {
    res.json(ListAvailableTicketsResponse.parse([]));
    return;
  }
  const rows = await ticketRows();
  const existing = await db
    .select({ ticketId: proposalsTable.ticketId })
    .from(proposalsTable)
    .where(eq(proposalsTable.technicianId, profile.id));
  const existingIds = new Set(existing.map((item) => item.ticketId));
  const compatible = [];
  for (const row of rows) {
    if (
      !["open", "awaiting_choice"].includes(row.status) ||
      existingIds.has(row.id) ||
      !categoryIds.includes(row.categoryId) ||
      !profile.modalities.includes(row.modality)
    ) {
      continue;
    }
    if (
      row.modality === "onsite" &&
      profile.serviceRegion &&
      row.serviceAddress &&
      !profile.serviceRegion
        .toLowerCase()
        .split(/[,\s]+/)
        .some((part) => part.length > 2 && row.serviceAddress!.toLowerCase().includes(part))
    ) {
      continue;
    }
    compatible.push(row);
  }
  res.json(ListAvailableTicketsResponse.parse(compatible));
});

router.post("/tickets", requireAuth, async (req, res): Promise<void> => {
  const profile = await activeProfileFor(req, res);
  if (!profile) return;
  if (profile.role !== "client") {
    res.status(403).json({ error: "Somente clientes podem abrir chamados." });
    return;
  }
  const parsed = CreateTicketBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const input = parsed.data;
  if (input.modality === "onsite" && !input.serviceAddress?.trim()) {
    res.status(400).json({ error: "Informe o endereço para atendimento presencial." });
    return;
  }
  const [category] = await db
    .select()
    .from(categoriesTable)
    .where(and(eq(categoriesTable.id, input.categoryId), eq(categoriesTable.active, true)))
    .limit(1);
  if (!category) {
    res.status(400).json({ error: "A categoria selecionada não está disponível." });
    return;
  }
  const [ticket] = await db
    .insert(ticketsTable)
    .values({
      clientId: profile.id,
      categoryId: input.categoryId,
      title: input.title.trim(),
      description: input.description.trim(),
      urgency: input.urgency,
      modality: input.modality,
      companyUnit: input.companyUnit?.trim() || null,
      serviceAddress: input.serviceAddress?.trim() || null,
    })
    .returning();
  await event(ticket.id, profile.id, "ticket_opened", null, "open");
  const techs = await db
    .select({ technicianId: technicianCategoriesTable.technicianId })
    .from(technicianCategoriesTable)
    .innerJoin(
      profilesTable,
      eq(technicianCategoriesTable.technicianId, profilesTable.id),
    )
    .where(
      and(
        eq(technicianCategoriesTable.categoryId, input.categoryId),
        eq(profilesTable.available, true),
        eq(profilesTable.status, "active"),
      ),
    );
  for (const item of techs) {
    const technician = (
      await db
        .select()
        .from(profilesTable)
        .where(eq(profilesTable.id, item.technicianId))
        .limit(1)
    )[0];
    if (technician?.modalities.includes(input.modality)) {
      await notify(
        item.technicianId,
        "new_ticket",
        "Novo chamado compatível",
        `Há um chamado em ${category.name} que pode combinar com seu perfil.`,
        ticket.id,
      );
    }
  }
  const [result] = await ticketRows([ticket.id]);
  res.status(201).json(CreateTicketResponse.parse(result));
});

router.get("/tickets/:ticketId", requireAuth, async (req, res): Promise<void> => {
  const profile = await activeProfileFor(req, res);
  if (!profile) return;
  const params = GetTicketParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [ticket] = await ticketRows([params.data.ticketId]);
  if (!ticket) {
    res.status(404).json({ error: "Chamado não encontrado." });
    return;
  }
  if (profile.role === "client" && ticket.clientId !== profile.id) {
    res.status(404).json({ error: "Chamado não encontrado." });
    return;
  }
  if (profile.role === "technician") {
    const ownsProposal = await db
      .select({ id: proposalsTable.id })
      .from(proposalsTable)
      .where(
        and(
          eq(proposalsTable.ticketId, ticket.id),
          eq(proposalsTable.technicianId, profile.id),
        ),
      )
      .limit(1);
    const ownsService = await db
      .select({ id: servicesTable.id })
      .from(servicesTable)
      .where(
        and(
          eq(servicesTable.ticketId, ticket.id),
          eq(servicesTable.technicianId, profile.id),
        ),
      )
      .limit(1);
    const canSeeOpen =
      ["open", "awaiting_choice"].includes(ticket.status) &&
      (await isCompatible(profile.id, ticket));
    if (!ownsProposal.length && !ownsService.length && !canSeeOpen) {
      res.status(404).json({ error: "Chamado não encontrado." });
      return;
    }
  }
  res.json(GetTicketResponse.parse(ticket));
});

router.get("/services/:serviceId", requireAuth, async (req, res): Promise<void> => {
  const profile = await activeProfileFor(req, res);
  if (!profile) return;
  const params = GetServiceParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [service] = await db
    .select()
    .from(servicesTable)
    .where(eq(servicesTable.id, params.data.serviceId))
    .limit(1);
  if (
    !service ||
    (profile.role !== "admin" &&
      service.clientId !== profile.id &&
      service.technicianId !== profile.id)
  ) {
    res.status(404).json({ error: "Atendimento não encontrado." });
    return;
  }
  res.json(GetServiceResponse.parse(service));
});

router.post("/tickets/:ticketId/cancel", requireAuth, async (req, res): Promise<void> => {
  const profile = await activeProfileFor(req, res);
  if (!profile) return;
  const params = CancelTicketParams.safeParse(req.params);
  const parsed = CancelTicketBody.safeParse(req.body ?? {});
  if (!params.success || !parsed.success) {
    res.status(400).json({ error: "Dados inválidos para cancelar o chamado." });
    return;
  }
  const [ticket] = await db
    .select()
    .from(ticketsTable)
    .where(and(eq(ticketsTable.id, params.data.ticketId), eq(ticketsTable.clientId, profile.id)))
    .limit(1);
  if (!ticket) {
    res.status(404).json({ error: "Chamado não encontrado." });
    return;
  }
  if (["completed", "cancelled"].includes(ticket.status)) {
    res.status(400).json({ error: "Este chamado não pode mais ser cancelado." });
    return;
  }
  const [updated] = await db
    .update(ticketsTable)
    .set({ status: "cancelled", cancelReason: parsed.data.reason ?? null })
    .where(eq(ticketsTable.id, ticket.id))
    .returning();
  await db
    .update(proposalsTable)
    .set({ status: "declined", updatedAt: new Date() })
    .where(and(eq(proposalsTable.ticketId, ticket.id), eq(proposalsTable.status, "pending")));
  await event(ticket.id, profile.id, "ticket_cancelled", ticket.status, "cancelled", parsed.data.reason ?? null);
  const [result] = await ticketRows([updated.id]);
  res.json(CancelTicketResponse.parse(result));
});

router.get("/tickets/:ticketId/proposals", requireAuth, async (req, res): Promise<void> => {
  const profile = await activeProfileFor(req, res);
  if (!profile) return;
  const params = ListTicketProposalsParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [ticket] = await db
    .select()
    .from(ticketsTable)
    .where(eq(ticketsTable.id, params.data.ticketId))
    .limit(1);
  if (!ticket || !(await canReadTicketHistory(profile, ticket.id))) {
    res.status(404).json({ error: "Chamado não encontrado." });
    return;
  }
  const proposals = await proposalRows(ticket.id);
  res.json(
    ListTicketProposalsResponse.parse(
      profile.role === "technician"
        ? proposals.filter((proposal) => proposal.technicianId === profile.id)
        : proposals,
    ),
  );
});

router.get("/tickets/:ticketId/attachments", requireAuth, async (req, res): Promise<void> => {
  const profile = await activeProfileFor(req, res);
  if (!profile) return;
  const params = ListTicketAttachmentsParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!(await canViewAssignedTicket(profile, params.data.ticketId))) {
    res.status(404).json({ error: "Chamado não encontrado." });
    return;
  }
  const rows = await db
    .select()
    .from(ticketAttachmentsTable)
    .where(eq(ticketAttachmentsTable.ticketId, params.data.ticketId))
    .orderBy(ticketAttachmentsTable.createdAt);
  res.json(ListTicketAttachmentsResponse.parse(rows));
});

router.get("/tickets/:ticketId/history", requireAuth, async (req, res): Promise<void> => {
  const profile = await activeProfileFor(req, res);
  if (!profile) return;
  const params = ListTicketHistoryParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!(await canReadTicketHistory(profile, params.data.ticketId))) {
    res.status(404).json({ error: "Chamado não encontrado." });
    return;
  }
  const history = await db
    .select()
    .from(ticketEventsTable)
    .where(eq(ticketEventsTable.ticketId, params.data.ticketId))
    .orderBy(ticketEventsTable.createdAt, ticketEventsTable.id);
  res.json(ListTicketHistoryResponse.parse(history));
});

router.post("/tickets/:ticketId/attachments", requireAuth, async (req, res): Promise<void> => {
  const profile = await activeProfileFor(req, res);
  if (!profile) return;
  const params = AddTicketAttachmentParams.safeParse(req.params);
  const parsed = AddTicketAttachmentBody.safeParse(req.body);
  if (!params.success || !parsed.success) {
    res.status(400).json({ error: "Dados de arquivo inválidos." });
    return;
  }
  if (!(await canViewAssignedTicket(profile, params.data.ticketId))) {
    res.status(404).json({ error: "Chamado não encontrado." });
    return;
  }
  if (profile.role === "technician") {
    const [service] = await db
      .select({ status: servicesTable.status })
      .from(servicesTable)
      .where(
        and(
          eq(servicesTable.ticketId, params.data.ticketId),
          eq(servicesTable.technicianId, profile.id),
        ),
      )
      .limit(1);
    if (!service || !["accepted", "in_service", "completed"].includes(service.status)) {
      res.status(403).json({ error: "Somente o profissional contratado pode anexar arquivos." });
      return;
    }
  }
  const input = parsed.data;
  const [pending] = await db
    .select()
    .from(pendingUploadsTable)
    .where(
      and(
        eq(pendingUploadsTable.objectPath, input.objectPath),
        eq(pendingUploadsTable.uploadedBy, profile.id),
      ),
    )
    .limit(1);
  if (
    !pending ||
    pending.claimedAt ||
    pending.expiresAt < new Date() ||
    pending.originalName !== input.originalName ||
    pending.contentType !== input.contentType ||
    pending.sizeBytes !== input.sizeBytes
  ) {
    res.status(400).json({ error: "O envio expirou ou os dados do arquivo não correspondem." });
    return;
  }
  const file = await getPrivateObjectFile(input.objectPath);
  const [metadata] = await file.getMetadata();
  if (
    Number(metadata.size) !== input.sizeBytes ||
    metadata.contentType !== input.contentType
  ) {
    res.status(400).json({ error: "O arquivo enviado não corresponde aos dados informados." });
    return;
  }
  const attachment = await db.transaction(async (tx) => {
    const [claimed] = await tx
      .update(pendingUploadsTable)
      .set({ claimedAt: new Date() })
      .where(
        and(
          eq(pendingUploadsTable.objectPath, input.objectPath),
          eq(pendingUploadsTable.uploadedBy, profile.id),
          sql`${pendingUploadsTable.claimedAt} is null`,
          sql`${pendingUploadsTable.expiresAt} > now()`,
        ),
      )
      .returning();
    if (!claimed) return undefined;
    const [created] = await tx
      .insert(ticketAttachmentsTable)
      .values({
        ticketId: params.data.ticketId,
        uploadedBy: profile.id,
        objectPath: input.objectPath,
        originalName: input.originalName,
        contentType: input.contentType,
        sizeBytes: input.sizeBytes,
      })
      .returning();
    return created;
  });
  if (!attachment) {
    res.status(409).json({ error: "Este arquivo já foi vinculado a um chamado." });
    return;
  }
  res.status(201).json(AddTicketAttachmentResponse.parse(attachment));
});

router.post("/storage/uploads/request-url", requireAuth, async (req, res): Promise<void> => {
  const profile = await activeProfileFor(req, res);
  if (!profile) return;
  const parsed = RequestUploadUrlBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  try {
    const { uploadURL, objectPath } = await createPrivateUploadUrl();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await db.insert(pendingUploadsTable).values({
      objectPath,
      uploadedBy: profile.id,
      originalName: parsed.data.name,
      contentType: parsed.data.contentType,
      sizeBytes: parsed.data.size,
      expiresAt,
    });
    res.json(
      RequestUploadUrlResponse.parse({
        uploadURL,
        objectPath,
        metadata: parsed.data,
      }),
    );
  } catch (error) {
    req.log.error({ err: error }, "Failed to create private upload URL");
    res.status(500).json({ error: "Não foi possível preparar o envio do arquivo." });
  }
});

router.get("/storage/objects/*objectPath", requireAuth, async (req, res): Promise<void> => {
  const profile = await activeProfileFor(req, res);
  if (!profile) return;
  const raw = req.params.objectPath;
  const objectPath = `/objects/${Array.isArray(raw) ? raw.join("/") : raw}`;
  const [attachment] = await db
    .select()
    .from(ticketAttachmentsTable)
    .where(eq(ticketAttachmentsTable.objectPath, objectPath))
    .limit(1);
  if (!attachment || !(await canViewAssignedTicket(profile, attachment.ticketId))) {
    res.status(404).json({ error: "Arquivo não encontrado." });
    return;
  }
  try {
    const file = await getPrivateObjectFile(objectPath);
    const [metadata] = await file.getMetadata();
    res.setHeader("Content-Type", attachment.contentType);
    res.setHeader("Content-Length", String(metadata.size ?? attachment.sizeBytes));
    res.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(attachment.originalName)}`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    file.createReadStream().on("error", () => res.destroy()).pipe(res);
  } catch {
    res.status(404).json({ error: "Arquivo não encontrado." });
  }
});

router.post("/tickets/:ticketId/proposals", requireAuth, async (req, res): Promise<void> => {
  const profile = await activeProfileFor(req, res);
  if (!profile) return;
  if (profile.role !== "technician") {
    res.status(403).json({ error: "Somente técnicos podem enviar propostas." });
    return;
  }
  const params = CreateProposalParams.safeParse(req.params);
  const parsed = CreateProposalBody.safeParse(req.body);
  if (!params.success || !parsed.success) {
    res.status(400).json({ error: "Confira os dados da proposta." });
    return;
  }
  if (
    !profile.professionalBio ||
    !profile.serviceRegion ||
    (await listCategoryIds(profile.id)).length === 0 ||
    profile.modalities.length === 0
  ) {
    res.status(400).json({ error: "Complete seu perfil profissional antes de enviar propostas." });
    return;
  }
  if (!profile.available) {
    res.status(403).json({ error: "Ative sua disponibilidade para enviar propostas." });
    return;
  }
  const [ticket] = await db
    .select()
    .from(ticketsTable)
    .where(eq(ticketsTable.id, params.data.ticketId))
    .limit(1);
  if (!ticket) {
    res.status(404).json({ error: "Chamado não encontrado." });
    return;
  }
  if (!["open", "awaiting_choice"].includes(ticket.status)) {
    res.status(409).json({ error: "A concorrência deste chamado já foi encerrada." });
    return;
  }
  if (!(await isCompatible(profile.id, ticket))) {
    res.status(403).json({ error: "Este chamado não é compatível com seu perfil." });
    return;
  }
  try {
    const [created] = await db
      .insert(proposalsTable)
      .values({
        ticketId: ticket.id,
        technicianId: profile.id,
        ...parsed.data,
      })
      .returning();
    if (ticket.status === "open") {
      await db
        .update(ticketsTable)
        .set({ status: "awaiting_choice" })
        .where(and(eq(ticketsTable.id, ticket.id), eq(ticketsTable.status, "open")));
    }
    await event(
      ticket.id,
      profile.id,
      "proposal_received",
      ticket.status,
      ticket.status === "open" ? "awaiting_choice" : ticket.status,
    );
    await notify(
      ticket.clientId,
      "new_proposal",
      "Nova proposta recebida",
      `Um técnico enviou uma proposta para “${ticket.title}”.`,
      ticket.id,
    );
    const proposals = await proposalRows(ticket.id);
    res.status(201).json(
      CreateProposalResponse.parse(
        proposals.find((item) => item.id === created.id),
      ),
    );
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      res.status(409).json({ error: "Você já enviou uma proposta para este chamado." });
      return;
    }
    throw error;
  }
});

router.get("/proposals/mine", requireAuth, async (req, res): Promise<void> => {
  const profile = await activeProfileFor(req, res);
  if (!profile) return;
  if (profile.role !== "technician") {
    res.status(403).json({ error: "Esta área é exclusiva para técnicos." });
    return;
  }
  const rows = await db
    .select({ ticketId: proposalsTable.ticketId })
    .from(proposalsTable)
    .where(eq(proposalsTable.technicianId, profile.id));
  const ids = [...new Set(rows.map((row) => row.ticketId))];
  const output = [];
  for (const id of ids) {
    const ticketProposals = await proposalRows(id);
    output.push(...ticketProposals.filter((item) => item.technicianId === profile.id));
  }
  res.json(ListMyProposalsResponse.parse(output));
});

router.patch("/proposals/:proposalId", requireAuth, async (req, res): Promise<void> => {
  const profile = await activeProfileFor(req, res);
  if (!profile) return;
  const params = UpdateProposalParams.safeParse(req.params);
  const parsed = UpdateProposalBody.safeParse(req.body);
  if (!params.success || !parsed.success) {
    res.status(400).json({ error: "Dados inválidos para atualizar a proposta." });
    return;
  }
  const [proposal] = await db
    .select()
    .from(proposalsTable)
    .where(
      and(
        eq(proposalsTable.id, params.data.proposalId),
        eq(proposalsTable.technicianId, profile.id),
      ),
    )
    .limit(1);
  if (!proposal) {
    res.status(404).json({ error: "Proposta não encontrada." });
    return;
  }
  if (proposal.status !== "pending") {
    res.status(409).json({ error: "Somente propostas pendentes podem ser alteradas." });
    return;
  }
  const [ticket] = await db
    .select()
    .from(ticketsTable)
    .where(eq(ticketsTable.id, proposal.ticketId))
    .limit(1);
  if (!ticket || !["open", "awaiting_choice"].includes(ticket.status)) {
    res.status(409).json({ error: "A concorrência já foi encerrada." });
    return;
  }
  const { withdraw, ...updates } = parsed.data;
  const [updated] = await db
    .update(proposalsTable)
    .set(withdraw ? { status: "withdrawn", updatedAt: new Date() } : { ...updates, updatedAt: new Date() })
    .where(eq(proposalsTable.id, proposal.id))
    .returning();
  await event(
    ticket.id,
    profile.id,
    withdraw ? "proposal_withdrawn" : "proposal_updated",
    ticket.status,
    ticket.status,
    withdraw ? null : `Proposta atualizada. Valor anterior: ${proposal.amountCents} centavos.`,
  );
  const proposals = await proposalRows(ticket.id);
  res.json(
    UpdateProposalResponse.parse(
      proposals.find((item) => item.id === updated.id),
    ),
  );
});

router.post("/proposals/:proposalId/accept", requireAuth, async (req, res): Promise<void> => {
  const profile = await activeProfileFor(req, res);
  if (!profile) return;
  const params = AcceptProposalParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  try {
    const service = await db.transaction(async (tx) => {
      const [proposal] = await tx
        .select()
        .from(proposalsTable)
        .where(eq(proposalsTable.id, params.data.proposalId))
        .limit(1);
      if (!proposal) return { error: "Proposta não encontrada.", status: 404 as const };
      const [ticket] = await tx
        .select()
        .from(ticketsTable)
        .where(eq(ticketsTable.id, proposal.ticketId))
        .for("update")
        .limit(1);
      if (!ticket || ticket.clientId !== profile.id) {
        return { error: "Proposta não encontrada.", status: 404 as const };
      }
      if (
        !["open", "awaiting_choice"].includes(ticket.status) ||
        proposal.status !== "pending"
      ) {
        return { error: "Este chamado já tem uma decisão registrada.", status: 409 as const };
      }
      const [accepted] = await tx
        .update(ticketsTable)
        .set({ status: "accepted", updatedAt: new Date() })
        .where(
          and(
            eq(ticketsTable.id, ticket.id),
            inArray(ticketsTable.status, ["open", "awaiting_choice"]),
          ),
        )
        .returning();
      if (!accepted) {
        return { error: "Outra decisão foi registrada para este chamado.", status: 409 as const };
      }
      await tx
        .update(proposalsTable)
        .set({ status: "accepted", updatedAt: new Date() })
        .where(eq(proposalsTable.id, proposal.id));
      await tx
        .update(proposalsTable)
        .set({ status: "declined", updatedAt: new Date() })
        .where(
          and(
            eq(proposalsTable.ticketId, ticket.id),
            eq(proposalsTable.status, "pending"),
            sql`${proposalsTable.id} <> ${proposal.id}`,
          ),
        );
      const [createdService] = await tx
        .insert(servicesTable)
        .values({
          ticketId: ticket.id,
          proposalId: proposal.id,
          clientId: profile.id,
          technicianId: proposal.technicianId,
          amountCents: proposal.amountCents,
        })
        .returning();
      await tx.insert(ticketEventsTable).values({
        ticketId: ticket.id,
        actorId: profile.id,
        eventType: "proposal_accepted",
        fromStatus: ticket.status,
        toStatus: "accepted",
      });
      await tx.insert(notificationsTable).values({
        userId: proposal.technicianId,
        kind: "proposal_accepted",
        title: "Sua proposta foi escolhida",
        message: `O cliente selecionou sua proposta para “${ticket.title}”.`,
        ticketId: ticket.id,
      });
      const otherTechs = await tx
        .select({ technicianId: proposalsTable.technicianId })
        .from(proposalsTable)
        .where(
          and(
            eq(proposalsTable.ticketId, ticket.id),
            eq(proposalsTable.status, "declined"),
          ),
        );
      for (const other of otherTechs) {
        if (other.technicianId !== proposal.technicianId) {
          await tx.insert(notificationsTable).values({
            userId: other.technicianId,
            kind: "proposal_not_selected",
            title: "Chamado encerrado",
            message: `O cliente escolheu outra proposta para “${ticket.title}”.`,
            ticketId: ticket.id,
          });
        }
      }
      return createdService;
    });
    if ("error" in service) {
      res.status(service.status).json({ error: service.error });
      return;
    }
    res.json(AcceptProposalResponse.parse(service));
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      res.status(409).json({ error: "Uma proposta já foi contratada para este chamado." });
      return;
    }
    throw error;
  }
});

router.post("/services/:serviceId/start", requireAuth, async (req, res): Promise<void> => {
  const profile = await activeProfileFor(req, res);
  if (!profile) return;
  if (profile.role !== "technician") {
    res.status(403).json({ error: "Somente o técnico contratado pode iniciar o serviço." });
    return;
  }
  const params = StartServiceParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [service] = await db
    .select()
    .from(servicesTable)
    .where(and(eq(servicesTable.id, params.data.serviceId), eq(servicesTable.technicianId, profile.id)))
    .limit(1);
  if (!service) {
    res.status(404).json({ error: "Atendimento não encontrado." });
    return;
  }
  if (service.status !== "accepted") {
    res.status(409).json({ error: "Este atendimento não pode ser iniciado neste estado." });
    return;
  }
  const [updated] = await db
    .update(servicesTable)
    .set({ status: "in_service", startedAt: new Date() })
    .where(and(eq(servicesTable.id, service.id), eq(servicesTable.status, "accepted")))
    .returning();
  await db.update(ticketsTable).set({ status: "in_service" }).where(eq(ticketsTable.id, service.ticketId));
  await event(service.ticketId, profile.id, "service_started", "accepted", "in_service");
  await notify(service.clientId, "service_started", "Atendimento iniciado", "O técnico iniciou o serviço.", service.ticketId);
  res.json(StartServiceResponse.parse(updated));
});

router.post("/services/:serviceId/complete", requireAuth, async (req, res): Promise<void> => {
  const profile = await activeProfileFor(req, res);
  if (!profile) return;
  if (profile.role !== "technician") {
    res.status(403).json({ error: "Somente o técnico contratado pode concluir o serviço." });
    return;
  }
  const params = CompleteServiceParams.safeParse(req.params);
  const parsed = CompleteServiceBody.safeParse(req.body);
  if (!params.success || !parsed.success) {
    res.status(400).json({ error: "Informe o diagnóstico, os procedimentos e a solução." });
    return;
  }
  const [service] = await db
    .select()
    .from(servicesTable)
    .where(and(eq(servicesTable.id, params.data.serviceId), eq(servicesTable.technicianId, profile.id)))
    .limit(1);
  if (!service) {
    res.status(404).json({ error: "Atendimento não encontrado." });
    return;
  }
  if (service.status !== "in_service") {
    res.status(409).json({ error: "O atendimento precisa estar em andamento para ser concluído." });
    return;
  }
  const [updated] = await db
    .update(servicesTable)
    .set({
      status: "completed",
      ...parsed.data,
      completedAt: new Date(),
    })
    .where(and(eq(servicesTable.id, service.id), eq(servicesTable.status, "in_service")))
    .returning();
  await db.update(ticketsTable).set({ status: "completed" }).where(eq(ticketsTable.id, service.ticketId));
  await event(service.ticketId, profile.id, "service_completed", "in_service", "completed");
  await notify(service.clientId, "service_completed", "Atendimento concluído", "O técnico registrou a conclusão do serviço. Você já pode avaliar o atendimento.", service.ticketId);
  res.json(CompleteServiceResponse.parse(updated));
});

router.post("/services/:serviceId/review", requireAuth, async (req, res): Promise<void> => {
  const profile = await activeProfileFor(req, res);
  if (!profile) return;
  if (profile.role !== "client") {
    res.status(403).json({ error: "Somente o cliente pode avaliar este atendimento." });
    return;
  }
  const params = ReviewServiceParams.safeParse(req.params);
  const parsed = ReviewServiceBody.safeParse(req.body);
  if (!params.success || !parsed.success) {
    res.status(400).json({ error: "Informe uma nota de 1 a 5." });
    return;
  }
  const [service] = await db
    .select()
    .from(servicesTable)
    .where(and(eq(servicesTable.id, params.data.serviceId), eq(servicesTable.clientId, profile.id)))
    .limit(1);
  if (!service || service.status !== "completed") {
    res.status(404).json({ error: "Atendimento concluído não encontrado." });
    return;
  }
  try {
    const [review] = await db
      .insert(reviewsTable)
      .values({
        serviceId: service.id,
        clientId: profile.id,
        technicianId: service.technicianId,
        ...parsed.data,
      })
      .returning();
    await notify(service.technicianId, "new_review", "Nova avaliação recebida", "Um cliente avaliou um atendimento concluído.", service.ticketId);
    await event(
      service.ticketId,
      profile.id,
      "service_reviewed",
      "completed",
      "completed",
      `Avaliação registrada: ${parsed.data.rating}/5.`,
    );
    res.status(201).json(ReviewServiceResponse.parse(review));
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      res.status(409).json({ error: "Este atendimento já recebeu uma avaliação." });
      return;
    }
    throw error;
  }
});

router.get("/notifications", requireAuth, async (req, res): Promise<void> => {
  const profile = await activeProfileFor(req, res);
  if (!profile) return;
  const rows = await db
    .select()
    .from(notificationsTable)
    .where(eq(notificationsTable.userId, profile.id))
    .orderBy(desc(notificationsTable.createdAt))
    .limit(100);
  res.json(ListNotificationsResponse.parse(rows));
});

router.post("/notifications/:notificationId/read", requireAuth, async (req, res): Promise<void> => {
  const profile = await activeProfileFor(req, res);
  if (!profile) return;
  const params = MarkNotificationReadParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [notification] = await db
    .update(notificationsTable)
    .set({ readAt: new Date() })
    .where(and(eq(notificationsTable.id, params.data.notificationId), eq(notificationsTable.userId, profile.id)))
    .returning();
  if (!notification) {
    res.status(404).json({ error: "Notificação não encontrada." });
    return;
  }
  res.json(MarkNotificationReadResponse.parse(notification));
});

router.get("/admin/overview", requireAuth, async (req, res): Promise<void> => {
  const profile = await activeProfileFor(req, res);
  if (!profile) return;
  if (profile.role !== "admin") {
    res.status(403).json({ error: "Acesso exclusivo para administradores." });
    return;
  }
  const [people] = await db
    .select({
      clients: sql<number>`count(*) filter (where ${profilesTable.role} = 'client')::int`,
      technicians: sql<number>`count(*) filter (where ${profilesTable.role} = 'technician')::int`,
    })
    .from(profilesTable);
  const [tickets] = await db
    .select({
      openTickets: sql<number>`count(*) filter (where ${ticketsTable.status} in ('open','awaiting_choice'))::int`,
      completedTickets: sql<number>`count(*) filter (where ${ticketsTable.status} = 'completed')::int`,
      cancelledTickets: sql<number>`count(*) filter (where ${ticketsTable.status} = 'cancelled')::int`,
    })
    .from(ticketsTable);
  const [serviceCounts] = await db
    .select({
      activeServices: sql<number>`count(*) filter (where ${servicesTable.status} in ('accepted','in_service'))::int`,
    })
    .from(servicesTable);
  const [proposalCounts] = await db
    .select({
      proposals: sql<number>`count(*)::int`,
      acceptedProposals: sql<number>`count(*) filter (where ${proposalsTable.status} = 'accepted')::int`,
    })
    .from(proposalsTable);
  res.json(
    GetAdminOverviewResponse.parse({
      ...people,
      ...tickets,
      ...serviceCounts,
      ...proposalCounts,
    }),
  );
});

router.get("/admin/users", requireAuth, async (req, res): Promise<void> => {
  const profile = await activeProfileFor(req, res);
  if (!profile) return;
  if (profile.role !== "admin") {
    res.status(403).json({ error: "Acesso exclusivo para administradores." });
    return;
  }
  const users = await db
    .select({
      id: profilesTable.id,
      role: profilesTable.role,
      fullName: profilesTable.fullName,
      email: profilesTable.email,
      status: profilesTable.status,
      createdAt: profilesTable.createdAt,
    })
    .from(profilesTable)
    .orderBy(desc(profilesTable.createdAt))
    .limit(250);
  res.json(ListAdminUsersResponse.parse(users));
});

router.patch("/admin/users/:userId/status", requireAuth, async (req, res): Promise<void> => {
  const admin = await activeProfileFor(req, res);
  if (!admin) return;
  if (admin.role !== "admin") {
    res.status(403).json({ error: "Acesso exclusivo para administradores." });
    return;
  }
  const params = UpdateAdminUserStatusParams.safeParse(req.params);
  const parsed = UpdateAdminUserStatusBody.safeParse(req.body);
  if (!params.success || !parsed.success) {
    res.status(400).json({ error: "Dados inválidos para atualizar a conta." });
    return;
  }
  if (params.data.userId === admin.id) {
    res.status(400).json({ error: "Não é possível suspender ou bloquear sua própria conta." });
    return;
  }
  const [target] = await db
    .select()
    .from(profilesTable)
    .where(eq(profilesTable.id, params.data.userId))
    .limit(1);
  if (!target) {
    res.status(404).json({ error: "Conta não encontrada." });
    return;
  }
  const [updated] = await db
    .update(profilesTable)
    .set({ status: parsed.data.status })
    .where(eq(profilesTable.id, target.id))
    .returning({
      id: profilesTable.id,
      role: profilesTable.role,
      fullName: profilesTable.fullName,
      email: profilesTable.email,
      status: profilesTable.status,
      createdAt: profilesTable.createdAt,
    });
  await db.insert(adminAuditLogsTable).values({
    adminId: admin.id,
    targetUserId: target.id,
    action: "account_status_changed",
    detail: `${target.status} -> ${updated.status}`,
  });
  res.json(UpdateAdminUserStatusResponse.parse(updated));
});

export default router;
