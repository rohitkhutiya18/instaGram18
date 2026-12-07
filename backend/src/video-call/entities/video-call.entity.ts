import { Column, Entity, PrimaryGeneratedColumn } from "typeorm";

@Entity()
export class VideoCall {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @Column()
    callerId!: string;

    @Column()
    receiverId!: string;

    @Column({ type: 'enum', enum: ['initiated', 'accepted', 'rejected', 'missed', 'ended'] })
    status!: string;

    @Column({ type: 'enum', enum: ['audio', 'video'] })
    callType!: string;

    @Column({ type: 'datetime' })
    startedAt!: Date;

    @Column({ type: 'datetime' })
    endedAt!: Date;

    @Column({ type: 'int' })
    duration!: number;

    @Column({ type: 'datetime' })
    createdAt!: Date;
}