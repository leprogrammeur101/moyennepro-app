import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, CreateDateColumn } from "typeorm";
import { Abonnement } from "./Abonnement";

export enum StatutPaiement {
  EN_ATTENTE = "EN_ATTENTE",
  PAYE = "PAYE",
  ECHOUE = "ECHOUE",
  MONTANT_INVALIDE = "MONTANT_INVALIDE",
}

@Entity("paiements")
export class Paiement {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @ManyToOne(() => Abonnement, (abonnement) => abonnement.paiements, { onDelete: "CASCADE" })
  abonnement!: Abonnement;

  @Column({ type: "decimal", precision: 10, scale: 2 })
  montant!: number; // en FCFA

  @Column()
  methode!: string; // ex: "Orange Money", "MTN Money", "Wave"

  @Column({ nullable: true })
  reference_transaction?: string;

  /**
   * Cycle de vie du paiement. L'idempotence du webhook CinetPay repose
   * dessus : un paiement PAYE ne peut plus être rejoué.
   */
  @Column({
    type: "enum",
    enum: StatutPaiement,
    default: StatutPaiement.EN_ATTENTE,
  })
  statut!: StatutPaiement;

  /** Montant réellement encaissé, tel que confirmé par CinetPay. */
  @Column({ type: "decimal", precision: 10, scale: 2, nullable: true })
  montant_recu?: number | null;

  @Column({ type: "timestamptz", nullable: true })
  date_confirmation?: Date | null;

  @CreateDateColumn()
  date!: Date;
}
